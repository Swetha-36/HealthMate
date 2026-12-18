import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlarmClock, Check, Utensils, X } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { formatTime12h } from '../../utils/dateUtils';
import StatusBadge from '../common/StatusBadge';

export default function TimelineItem({
  dose,
  isLast = false,
  highlighted = false,
  onMarkTaken,
  onMarkSkipped,
  onRemindLater,
  onPressMedicine,
}) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const isCompleted = dose.status === 'Taken' || dose.status === 'Skipped';
  const displayStatus = dose.status === 'Scheduled' ? 'Upcoming' : dose.status;

  const nodeColor =
    dose.status === 'Taken'
      ? COLORS.primary
      : dose.status === 'Pending' || dose.status === 'Unconfirmed' || dose.status === 'Snoozed'
        ? COLORS.warning
        : dose.status === 'Missed'
          ? COLORS.danger
          : COLORS.secondary;

  return (
    <View style={styles.row}>
      {/* Time & Vertical Rail */}
      <View style={styles.railCol}>
        <Text style={styles.timeText}>{formatTime12h(dose.scheduledTime)}</Text>
        <View style={styles.lineWrap}>
          <View
            style={[
              styles.node,
              {
                backgroundColor:
                  dose.status === 'Taken' ? COLORS.primaryFill : COLORS.surface,
                borderColor: nodeColor,
              },
            ]}
          >
            {dose.status === 'Taken' ? (
              <Check size={10} color={COLORS.textInverse} strokeWidth={3} />
            ) : null}
          </View>
          {!isLast ? <View style={styles.connector} /> : null}
        </View>
      </View>

      {/* Dose Card Content */}
      <View
        style={[
          styles.card,
          depthEnabled && LAYER_STYLES.card,
          isCompleted && styles.cardCompleted,
          highlighted && styles.highlight,
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={onPressMedicine}
          accessibilityRole="button"
          accessibilityLabel={`View details for ${dose.medicineName}`}
          style={styles.cardTop}
        >
          <View style={styles.titleWrap}>
            <Text style={TYPOGRAPHY.h3}>
              {dose.medicineName}
            </Text>
            <Text style={styles.dosageText}>{dose.dosage}</Text>
          </View>
          <StatusBadge
            label={displayStatus}
            tone={displayStatus === 'Upcoming' ? 'mint' : undefined}
            showDot
          />
        </TouchableOpacity>

        <View style={styles.instructionRow}>
          <Utensils size={13} color={COLORS.primary} />
          <Text style={styles.instructionText}>
            {dose.foodInstruction || 'No food instruction'}
          </Text>
        </View>

        {dose.snoozedUntil && !isCompleted ? (
          <Text style={styles.snoozeText}>
            Reminder snoozed until {formatTime12h(dose.snoozedUntil)}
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
              depthEnabled &&
                (dose.status === 'Taken' ? LAYER_STYLES.btnPrimary : LAYER_STYLES.btnSoftMint),
            ]}
          >
            <Check
              size={ICON_SIZES.xs}
              color={dose.status === 'Taken' ? COLORS.textInverse : COLORS.primary}
            />
            <Text
              style={[
                styles.actionText,
                {
                  color:
                    dose.status === 'Taken' ? COLORS.textInverse : COLORS.primary,
                },
              ]}
            >
              {dose.status === 'Taken' ? 'Taken' : 'Mark Taken'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onMarkSkipped}
            accessibilityRole="button"
            accessibilityLabel={`Skip dose for ${dose.medicineName}`}
            style={[
              styles.actionBtn,
              styles.compactBtn,
              dose.status === 'Skipped' ? styles.skipActive : styles.skipBtn,
              depthEnabled && styles.skipBtnDepth,
            ]}
          >
            <X
              size={ICON_SIZES.xs}
              color={
                dose.status === 'Skipped'
                  ? COLORS.textInverse
                  : COLORS.textSecondary
              }
            />
            <Text
              style={[
                styles.actionText,
                {
                  color:
                    dose.status === 'Skipped'
                      ? COLORS.textInverse
                      : COLORS.textSecondary,
                },
              ]}
            >
              Skip
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onRemindLater}
            accessibilityRole="button"
            accessibilityLabel={`Remind later for ${dose.medicineName}`}
            style={[
              styles.actionBtn,
              styles.compactBtn,
              styles.laterBtn,
              depthEnabled && LAYER_STYLES.btnSoftMint,
            ]}
          >
            <AlarmClock size={ICON_SIZES.xs} color={COLORS.primary} />
            <Text style={[styles.actionText, { color: COLORS.primary }]}>
              Later
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  railCol: {
    width: 74,
    paddingTop: 6,
    alignItems: 'flex-start',
  },
  timeText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  lineWrap: {
    flex: 1,
    alignItems: 'center',
    width: 24,
    marginTop: 8,
    marginLeft: 18,
  },
  node: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connector: {
    flex: 1,
    width: 2,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
  card: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.subtle,
  },
  highlight: { borderColor: COLORS.primary, borderBottomColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  cardCompleted: {
    backgroundColor: COLORS.mintSoft,
    borderColor: COLORS.borderLight,
  },
  cardTop: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleWrap: {
    flexGrow: 1, flexBasis: 120,
  },
  dosageText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.sm,
  },
  instructionText: {
    flexShrink: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  snoozeText: {
    fontSize: 12,
    color: COLORS.warningText,
    fontWeight: '600',
    marginTop: 4,
  },
  actionsRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: 6,
    marginTop: SPACING.md,
  },
  actionBtn: {
    minHeight: 44,
    minWidth: 102,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    borderWidth: 1,
    flex: 1.35,
  },
  compactBtn: {
    flex: 0.85, minWidth: 68,
  },
  takenBtn: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.mintBorder,
  },
  takenActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  skipBtn: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.border,
  },
  skipBtnDepth: {
    borderBottomWidth: 2,
    borderBottomColor: COLORS.depthNeutralRim,
  },
  skipActive: {
    backgroundColor: COLORS.neutralFill,
    borderColor: COLORS.neutral,
  },
  laterBtn: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.mintBorder,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
  },
}));
