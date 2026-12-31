import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlarmClock,
  CheckCircle2,
  Clock,
  Info,
  Moon,
  Pill,
  Sun,
  Sunrise,
  Utensils,
  UtensilsCrossed,
  X,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  extractTabletQuantity,
  getMealInstructionMeta,
  getMedicinePhotoUri,
  medicineReminderService,
  SNOOZE_INTERVALS,
} from '../services/medicineReminderService';
import { formatDisplayDate, formatTime12h, toLocalDateString } from '../utils/dateUtils';

function formatActiveDuration(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function renderMealIcon(iconKey, color) {
  switch (iconKey) {
    case 'sunrise':
      return <Sunrise size={19} color={color} />;
    case 'sun':
      return <Sun size={19} color={color} />;
    case 'moon':
      return <Moon size={19} color={color} />;
    case 'utensilsCrossed':
      return <UtensilsCrossed size={19} color={color} />;
    case 'utensils':
      return <Utensils size={19} color={color} />;
    default:
      return <Clock size={19} color={color} />;
  }
}

export default function MedicineReminderScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const {
    medicineId,
    scheduledTime: paramTime,
    scheduledDate: paramDate,
    queue: paramQueue = null,
    isPreview = false,
    isSnooze: paramIsSnooze = false,
    isOverdue: paramIsOverdue = false,
    snoozeCount: paramSnoozeCount = 0,
  } = route.params || {};

  const { medicines, refreshAll } = useAppData();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const queue = useMemo(() => {
    if (Array.isArray(paramQueue) && paramQueue.length > 0) {
      return paramQueue;
    }
    return [
      {
        medicineId,
        scheduledTime: paramTime,
        scheduledDate: paramDate || toLocalDateString(new Date()),
        isSnooze: paramIsSnooze,
        isOverdue: paramIsOverdue,
        snoozeCount: paramSnoozeCount,
      },
    ];
  }, [paramQueue, medicineId, paramTime, paramDate, paramIsSnooze, paramIsOverdue, paramSnoozeCount]);

  const [queueIndex, setQueueIndex] = useState(0);
  const currentItem = queue[queueIndex] || queue[0];

  const medicine =
    medicines.find((m) => m.id === currentItem?.medicineId) ||
    medicines.find((m) => m.status === 'Active') ||
    medicines[0] ||
    null;

  const scheduledDate = currentItem?.scheduledDate || toLocalDateString(new Date());
  const scheduledTime = currentItem?.scheduledTime || medicine?.timings?.[0] || '08:00';

  const [reminderRecord, setReminderRecord] = useState(null);
  const [reminderSettings, setReminderSettings] = useState(null);
  const [showSnoozePicker, setShowSnoozePicker] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmation, setConfirmation] = useState(null); // { kind: 'taken' | 'snooze', text }
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [pulseAnim] = useState(() => new Animated.Value(1));

  // Gentle tabletop breathing animation (disabled if user prefers reduced motion)
  useEffect(() => {
    if (reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, reduceMotion]);

  // Visible active timer counting how long the reminder has been active
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [queueIndex]);

  // Initialize reminder record & start haptic/sound alert feedback
  useEffect(() => {
    let active = true;
    async function init() {
      const loadedSettings = await medicineReminderService.getSettings();
      if (!active) return;
      setReminderSettings(loadedSettings);

      if (medicine) {
        const record = await medicineReminderService.createOrGetReminder({
          medicine,
          date: scheduledDate,
          scheduledTime,
        });
        if (active) setReminderRecord(record);
      }

      if (loadedSettings.soundEnabled || loadedSettings.vibrationEnabled) {
        medicineReminderService.startAlertFeedback(loadedSettings);
      }
    }
    init();

    return () => {
      active = false;
      medicineReminderService.stopAlertFeedback();
    };
  }, [medicine, scheduledDate, scheduledTime]);

  const resolveTargetReminder = async () => {
    if (reminderRecord) return reminderRecord;
    return medicineReminderService.createOrGetReminder({
      medicine,
      date: scheduledDate,
      scheduledTime,
    });
  };

  const advanceOrClose = () => {
    if (queueIndex + 1 < queue.length) {
      setQueueIndex((idx) => idx + 1);
      setReminderRecord(null);
      setShowSnoozePicker(false);
      setConfirmation(null);
      setActiveSeconds(0);
      setBusyAction(false);
    } else {
      navigation.goBack();
    }
  };

  const displayName = medicine?.name || reminderRecord?.medicineName || 'Scheduled Medication';
  const quantityText = medicine
    ? medicine.quantity || extractTabletQuantity(medicine.dosage, medicine.type)
    : reminderRecord?.quantity || '1 tablet';
  const displayDosage = medicine?.dosage || reminderRecord?.dosage || quantityText;
  const displayFoodInstruction =
    medicine?.foodInstruction || reminderRecord?.foodInstruction || 'No instruction';
  const mealMeta = getMealInstructionMeta(displayFoodInstruction);
  const additionalInstructions = (
    medicine?.instructions ||
    medicine?.notes ||
    reminderRecord?.instructions ||
    ''
  ).trim();
  const photoUri =
    reminderSettings?.showTabletPhoto === false
      ? null
      : getMedicinePhotoUri(medicine) || reminderRecord?.medicinePhotoUrl || null;
  const showNotes = reminderSettings?.showPrescriptionNotes !== false;

  const isSnoozedAlert = Boolean(currentItem?.isSnooze || reminderRecord?.status === 'Snoozed');
  const isOverdueAlert = Boolean(currentItem?.isOverdue);
  const snoozeCount = Math.max(
    Number(currentItem?.snoozeCount || 0),
    Number(reminderRecord?.snoozeCount || 0)
  );

  let statusLabel = 'Medication Reminder';
  let dotColor = '#4ADE80';
  if (isPreview) {
    statusLabel = 'Reminder Preview';
    dotColor = '#60A5FA';
  } else if (isSnoozedAlert) {
    statusLabel = 'Snoozed Reminder';
    dotColor = '#FBBF24';
  } else if (isOverdueAlert) {
    statusLabel = 'Overdue Reminder';
    dotColor = '#F97316';
  }

  const handleTaken = async () => {
    if (!medicine && !reminderRecord) return;
    if (busyAction) return;
    setBusyAction(true);
    setShowSnoozePicker(false);
    medicineReminderService.stopAlertFeedback();
    medicineReminderService.triggerActionHaptic('TAKEN');
    try {
      const target = await resolveTargetReminder();
      await medicineReminderService.markReminderTaken(target);
      await refreshAll();
      const nowTime = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      setConfirmation({
        kind: 'taken',
        text: `Marked ${displayName} as taken at ${nowTime}.`,
      });
      setTimeout(advanceOrClose, 900);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not mark dose as taken.');
      setBusyAction(false);
    }
  };

  const handleSnooze = async (minutes) => {
    if (!medicine && !reminderRecord) return;
    if (busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    medicineReminderService.triggerActionHaptic('SNOOZE');
    try {
      const target = await resolveTargetReminder();
      const enrichedTarget = {
        ...target,
        medicineName: displayName,
        dosage: displayDosage,
        foodInstruction: displayFoodInstruction,
        instructions: additionalInstructions,
        medicinePhotoUrl: getMedicinePhotoUri(medicine) || target?.medicinePhotoUrl || null,
      };
      await medicineReminderService.snoozeReminder(enrichedTarget, minutes);
      await refreshAll();
      const targetLabel =
        minutes === 0
          ? 'Reminding you immediately...'
          : `Snoozed for ${minutes} min — next reminder at ${new Date(
              Date.now() + minutes * 60 * 1000
            ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`;
      setConfirmation({ kind: 'snooze', text: targetLabel });
      setTimeout(advanceOrClose, 750);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not snooze reminder.');
      setBusyAction(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, isTablet && styles.scrollTablet]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Status Badge, Active Timer & Preview Close */}
        <View style={styles.topBar}>
          <View style={styles.statusPill}>
            <View style={[styles.liveDot, { backgroundColor: dotColor }]} />
            <Text style={styles.statusPillText}>
              {statusLabel}
              {queue.length > 1 ? ` • ${queueIndex + 1} of ${queue.length}` : ''}
            </Text>
          </View>
          <View style={styles.topRightGroup}>
            <View style={styles.timerBadge}>
              <Clock size={13} color="#FFFFFF" />
              <Text style={styles.timerText}>{formatActiveDuration(activeSeconds)}</Text>
            </View>
            {isPreview ? (
              <TouchableOpacity
                onPress={() => {
                  medicineReminderService.stopAlertFeedback();
                  navigation.goBack();
                }}
                accessibilityRole="button"
                accessibilityLabel="Close reminder preview"
                style={styles.previewCloseBtn}
              >
                <X size={18} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Main Center Content: Tablet Photo + Medication Details */}
        <View style={[styles.mainSection, isTablet && styles.mainSectionTablet]}>
          <View style={styles.photoColumn}>
            <Animated.View
              style={[
                styles.pulseRing,
                isTablet && styles.pulseRingTablet,
                { transform: [{ scale: pulseAnim }] },
              ]}
            >
              <View style={[styles.photoCard, isTablet && styles.photoCardTablet]}>
                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={styles.tabletPhoto}
                    resizeMode="cover"
                    accessibilityLabel={`Photograph of ${displayName}`}
                  />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Pill size={isTablet ? 76 : 62} color={COLORS.primary} />
                    <Text style={styles.placeholderLabel}>
                      {medicine?.type || reminderRecord?.medicineType || 'Tablet'}
                    </Text>
                  </View>
                )}
              </View>
            </Animated.View>
          </View>

          <View style={[styles.infoColumn, isTablet && styles.infoColumnTablet]}>
            <Text style={styles.reminderMessage}>
              {isSnoozedAlert
                ? `Reminder repeated${snoozeCount > 0 ? ` • Snoozed ${snoozeCount}×` : ''}`
                : 'Time to take your medicine'}
            </Text>
            <Text style={[styles.medicineName, isTablet && styles.medicineNameTablet]}>
              {displayName}
            </Text>

            {/* Highlighted Dosage Pill */}
            <View style={styles.dosageBadge}>
              <Pill size={17} color="#FFFFFF" />
              <Text style={[styles.dosageBadgeText, isTablet && styles.dosageTextTablet]}>
                {displayDosage}
              </Text>
            </View>

            {/* Structured Medication Details Card */}
            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <View style={styles.detailIconBox}>
                  <Clock size={18} color={COLORS.primary} />
                </View>
                <View style={styles.detailTextCol}>
                  <Text style={styles.detailLabel}>Scheduled Time</Text>
                  <Text style={styles.detailValue}>
                    {formatTime12h(scheduledTime)} • {formatDisplayDate(scheduledDate)}
                  </Text>
                </View>
              </View>

              {mealMeta ? (
                <View style={[styles.detailRow, styles.detailDivider]}>
                  <View style={styles.mealIconBox}>
                    {renderMealIcon(mealMeta.iconKey, '#B45309')}
                  </View>
                  <View style={styles.detailTextCol}>
                    <Text style={styles.detailLabel}>Meal Instruction</Text>
                    <Text style={styles.detailValue}>{mealMeta.label}</Text>
                  </View>
                </View>
              ) : null}

              {showNotes && additionalInstructions ? (
                <View style={[styles.detailRow, styles.detailDivider]}>
                  <View style={styles.noteIconBox}>
                    <Info size={18} color={COLORS.primary} />
                  </View>
                  <View style={styles.detailTextCol}>
                    <Text style={styles.detailLabel}>Additional Instructions</Text>
                    <Text style={styles.notesText}>{additionalInstructions}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {/* Confirmation Message Banner */}
        {confirmation ? (
          <View
            style={[
              styles.confirmBanner,
              confirmation.kind === 'snooze' ? styles.confirmSnoozeBanner : styles.confirmTakenBanner,
            ]}
          >
            {confirmation.kind === 'snooze' ? (
              <AlarmClock size={19} color="#78350F" />
            ) : (
              <CheckCircle2 size={19} color="#14532D" />
            )}
            <Text
              style={[
                styles.confirmText,
                confirmation.kind === 'snooze' ? styles.confirmSnoozeText : styles.confirmTakenText,
              ]}
            >
              {confirmation.text}
            </Text>
          </View>
        ) : null}

        {/* Snooze Duration Picker (0, 5, 10, 15, 30, 60 min) */}
        {showSnoozePicker ? (
          <View style={styles.snoozePanel}>
            <Text style={styles.snoozeTitle}>Remind me again in:</Text>
            <View style={styles.snoozeGrid}>
              {SNOOZE_INTERVALS.map((mins) => (
                <TouchableOpacity
                  key={mins}
                  activeOpacity={0.82}
                  disabled={busyAction}
                  onPress={() => handleSnooze(mins)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    mins === 0
                      ? 'Remind me immediately, 0 minutes'
                      : `Snooze for ${mins} minutes`
                  }
                  style={styles.snoozeOptionBtn}
                >
                  <Text style={styles.snoozeOptionText}>{mins} min</Text>
                  {mins === 0 ? (
                    <Text style={styles.snoozeOptionSub}>Now</Text>
                  ) : null}
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => setShowSnoozePicker(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel snooze selection"
              style={styles.snoozeCancelBtn}
            >
              <Text style={styles.snoozeCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Two Prominent Action Buttons: TAKEN (Green) & SNOOZE (Orange/Amber) */}
        <View style={[styles.actionsRow, isTablet && styles.actionsRowTablet]}>
          <TouchableOpacity
            activeOpacity={0.88}
            disabled={busyAction || (!medicine && !reminderRecord)}
            onPress={handleTaken}
            accessibilityRole="button"
            accessibilityLabel="Taken: mark medication as taken"
            style={[styles.actionBtn, styles.takenBtn, isTablet && styles.actionBtnTablet]}
          >
            <CheckCircle2 size={24} color="#FFFFFF" />
            <Text style={styles.actionText}>TAKEN</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.88}
            disabled={busyAction || (!medicine && !reminderRecord)}
            onPress={() => setShowSnoozePicker((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="Snooze: choose when to remind again"
            style={[styles.actionBtn, styles.snoozeBtn, isTablet && styles.actionBtnTablet]}
          >
            <AlarmClock size={24} color="#FFFFFF" />
            <Text style={styles.actionText}>SNOOZE</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.primaryDark,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    padding: SPACING.xl,
    paddingBottom: SPACING.xxl,
    gap: SPACING.lg,
  },
  scrollTablet: {
    maxWidth: 880,
    width: '100%',
    alignSelf: 'center',
    justifyContent: 'center',
    gap: SPACING.xxl,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  topRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  liveDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#4ADE80',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  timerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  previewCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainSection: {
    alignItems: 'center',
    gap: SPACING.lg,
  },
  mainSectionTablet: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xxl,
  },
  photoColumn: {
    alignItems: 'center',
  },
  pulseRing: {
    width: 172,
    height: 172,
    borderRadius: 86,
    backgroundColor: 'rgba(168, 196, 181, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRingTablet: {
    width: 220,
    height: 220,
    borderRadius: 110,
  },
  photoCard: {
    width: 152,
    height: 152,
    borderRadius: 76,
    backgroundColor: COLORS.surface,
    borderWidth: 4,
    borderColor: COLORS.secondary,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.elevated,
  },
  photoCardTablet: {
    width: 194,
    height: 194,
    borderRadius: 97,
  },
  tabletPhoto: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  placeholderLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    textTransform: 'uppercase',
  },
  infoColumn: {
    alignItems: 'center',
    width: '100%',
    gap: SPACING.sm,
  },
  infoColumnTablet: {
    flex: 1,
    alignItems: 'flex-start',
  },
  reminderMessage: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2EFE9',
    textAlign: 'center',
  },
  medicineName: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  medicineNameTablet: {
    fontSize: 36,
    textAlign: 'left',
  },
  dosageBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  dosageBadgeText: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  dosageTextTablet: {
    fontSize: 22,
  },
  detailsCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginTop: SPACING.xs,
    gap: SPACING.sm,
    ...SHADOWS.card,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  detailDivider: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  detailIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mealIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTextCol: {
    flex: 1,
    gap: 2,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  notesText: {
    ...TYPOGRAPHY.body,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  confirmBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  confirmTakenBanner: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  confirmSnoozeBanner: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  confirmTakenText: {
    color: '#14532D',
  },
  confirmSnoozeText: {
    color: '#78350F',
  },
  snoozePanel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.elevated,
  },
  snoozeTitle: {
    ...TYPOGRAPHY.h3,
    textAlign: 'center',
    color: COLORS.textPrimary,
  },
  snoozeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    justifyContent: 'space-between',
  },
  snoozeOptionBtn: {
    width: '31%',
    minHeight: 54,
    borderRadius: RADIUS.md,
    backgroundColor: '#FFF7ED',
    borderWidth: 1.5,
    borderColor: '#C2410C',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  snoozeOptionText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#9A3412',
  },
  snoozeOptionSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
    marginTop: 1,
  },
  snoozeCancelBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  snoozeCancelText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  actionsRowTablet: {
    gap: SPACING.lg,
  },
  actionBtn: {
    flex: 1,
    minHeight: 66,
    borderRadius: RADIUS.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: SPACING.md,
    ...SHADOWS.elevated,
  },
  actionBtnTablet: {
    minHeight: 74,
  },
  takenBtn: {
    backgroundColor: '#15803D',
  },
  snoozeBtn: {
    backgroundColor: '#B45309',
  },
  actionText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
}));
