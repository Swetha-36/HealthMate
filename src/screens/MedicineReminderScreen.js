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
  Pill,
  Utensils,
  X,
  XCircle,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  extractTabletQuantity,
  getMedicinePhotoUri,
  medicineReminderService,
} from '../services/medicineReminderService';
import { formatDisplayDate, formatTime12h, toLocalDateString } from '../utils/dateUtils';

const LATER_INTERVALS = [5, 10, 15];

function formatActiveDuration(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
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
      },
    ];
  }, [paramQueue, medicineId, paramTime, paramDate]);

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
  const [showLaterPicker, setShowLaterPicker] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [confirmationMsg, setConfirmationMsg] = useState('');
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [pulseAnim] = useState(() => new Animated.Value(1));

  // Gentle tabletop breathing animation (disabled if user prefers reduced motion)
  useEffect(() => {
    if (reduceMotion) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.06,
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
      setShowLaterPicker(false);
      setConfirmationMsg('');
      setActiveSeconds(0);
      setBusyAction(false);
    } else {
      navigation.goBack();
    }
  };

  const handleTaken = async () => {
    if (!medicine || busyAction) return;
    setBusyAction(true);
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
      setConfirmationMsg(`Marked ${medicine.name} as taken at ${nowTime}.`);
      setTimeout(advanceOrClose, 900);
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not mark dose as taken.');
      setBusyAction(false);
    }
  };

  const handleSkip = async () => {
    if (!medicine || busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    medicineReminderService.triggerActionHaptic('SKIP');
    try {
      const target = await resolveTargetReminder();
      await medicineReminderService.markReminderSkipped(target);
      await refreshAll();
      advanceOrClose();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not skip dose.');
      setBusyAction(false);
    }
  };

  const handleSnooze = async (minutes) => {
    if (!medicine || busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    medicineReminderService.triggerActionHaptic('LATER');
    try {
      const target = await resolveTargetReminder();
      await medicineReminderService.snoozeReminder(target, minutes);
      await refreshAll();
      advanceOrClose();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not postpone reminder.');
      setBusyAction(false);
    }
  };

  const handleDismiss = async () => {
    if (busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    medicineReminderService.triggerActionHaptic('DISMISS');
    try {
      if (medicine) {
        const target = await resolveTargetReminder();
        await medicineReminderService.dismissReminder(target);
      }
      advanceOrClose();
    } catch {
      navigation.goBack();
    }
  };

  const photoUri = getMedicinePhotoUri(medicine);
  const quantityText = medicine
    ? medicine.quantity || extractTabletQuantity(medicine.dosage, medicine.type)
    : '1 tablet';
  const hasFoodInstruction =
    medicine?.foodInstruction && medicine.foodInstruction !== 'No instruction';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, isTablet && styles.scrollTablet]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Incoming-Call Status & Active Timer */}
        <View style={styles.topBar}>
          <View style={styles.statusPill}>
            <View style={styles.liveDot} />
            <Text style={styles.statusPillText}>
              {isPreview ? 'Reminder Preview' : 'Medication Reminder'}
              {queue.length > 1 ? ` • ${queueIndex + 1} of ${queue.length}` : ''}
            </Text>
          </View>
          <View style={styles.timerBadge}>
            <Clock size={13} color={COLORS.textInverse} />
            <Text style={styles.timerText}>Active {formatActiveDuration(activeSeconds)}</Text>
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
                    accessibilityLabel={`Photograph of ${medicine?.name || 'medication'}`}
                  />
                ) : (
                  <View style={styles.photoPlaceholder}>
                    <Pill size={isTablet ? 80 : 64} color={COLORS.primary} />
                    <Text style={styles.placeholderLabel}>
                      {medicine?.type || 'Tablet'}
                    </Text>
                  </View>
                )}
              </View>
            </Animated.View>
          </View>

          <View style={[styles.infoColumn, isTablet && styles.infoColumnTablet]}>
            <Text style={styles.reminderMessage}>
              Time to take your scheduled medication
            </Text>
            <Text style={[styles.medicineName, isTablet && styles.medicineNameTablet]}>
              {medicine?.name || 'Scheduled Medication'}
            </Text>
            <Text style={[styles.dosageText, isTablet && styles.dosageTextTablet]}>
              {medicine?.dosage || quantityText}
            </Text>

            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <Clock size={17} color={COLORS.primary} />
                <Text style={styles.detailValue}>
                  Scheduled: {formatTime12h(scheduledTime)} • {formatDisplayDate(scheduledDate)}
                </Text>
              </View>

              {hasFoodInstruction ? (
                <View style={styles.detailRow}>
                  <Utensils size={17} color={COLORS.secondaryDark} />
                  <Text style={styles.detailValue}>{medicine.foodInstruction}</Text>
                </View>
              ) : null}

              {medicine?.instructions ? (
                <Text style={styles.notesText} numberOfLines={2}>
                  {medicine.instructions}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        {/* Confirmation Message Banner */}
        {confirmationMsg ? (
          <View style={styles.confirmBanner}>
            <CheckCircle2 size={18} color={COLORS.primaryDark} />
            <Text style={styles.confirmText}>{confirmationMsg}</Text>
          </View>
        ) : null}

        {/* Snooze Interval Picker when LATER is tapped */}
        {showLaterPicker ? (
          <View style={styles.laterPanel}>
            <Text style={styles.laterTitle}>Postpone reminder for:</Text>
            <View style={styles.laterOptionsRow}>
              {LATER_INTERVALS.map((mins) => (
                <TouchableOpacity
                  key={mins}
                  disabled={busyAction}
                  onPress={() => handleSnooze(mins)}
                  accessibilityRole="button"
                  accessibilityLabel={`Snooze for ${mins} minutes`}
                  style={styles.laterOptionBtn}
                >
                  <Text style={styles.laterOptionText}>{mins} min</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => setShowLaterPicker(false)}
              style={styles.laterCancelBtn}
            >
              <Text style={styles.laterCancelText}>Back to Actions</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Four Prominent Action Buttons */}
        <View style={[styles.actionsGrid, isTablet && styles.actionsGridTablet]}>
          <TouchableOpacity
            activeOpacity={0.86}
            disabled={busyAction || !medicine}
            onPress={handleTaken}
            accessibilityRole="button"
            accessibilityLabel="Taken: mark medication as taken"
            style={[styles.actionBtn, styles.takenBtn, isTablet && styles.actionBtnTablet]}
          >
            <CheckCircle2 size={22} color={COLORS.primaryDark} />
            <Text style={[styles.actionText, { color: COLORS.primaryDark }]}>
              TAKEN
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            disabled={busyAction || !medicine}
            onPress={handleSkip}
            accessibilityRole="button"
            accessibilityLabel="Skip: skip this scheduled dose"
            style={[styles.actionBtn, styles.skipBtn, isTablet && styles.actionBtnTablet]}
          >
            <XCircle size={22} color="#FFFFFF" />
            <Text style={styles.actionText}>SKIP</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            disabled={busyAction || !medicine}
            onPress={() => setShowLaterPicker((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel="Later: postpone reminder"
            style={[styles.actionBtn, styles.laterBtn, isTablet && styles.actionBtnTablet]}
          >
            <AlarmClock size={22} color="#FFFFFF" />
            <Text style={styles.actionText}>LATER</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.86}
            disabled={busyAction}
            onPress={handleDismiss}
            accessibilityRole="button"
            accessibilityLabel="Dismiss: close reminder without marking taken"
            style={[styles.actionBtn, styles.dismissBtn, isTablet && styles.actionBtnTablet]}
          >
            <X size={22} color={COLORS.textInverse} />
            <Text style={styles.actionText}>DISMISS</Text>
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
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#8BE2B6',
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  timerText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
    fontVariant: ['tabular-nums'],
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
    width: 186,
    height: 186,
    borderRadius: 93,
    backgroundColor: 'rgba(168, 196, 181, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRingTablet: {
    width: 224,
    height: 224,
    borderRadius: 112,
  },
  photoCard: {
    width: 164,
    height: 164,
    borderRadius: 82,
    backgroundColor: COLORS.surface,
    borderWidth: 4,
    borderColor: COLORS.secondary,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.elevated,
  },
  photoCardTablet: {
    width: 196,
    height: 196,
    borderRadius: 98,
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
    gap: SPACING.xs,
  },
  infoColumnTablet: {
    flex: 1,
    alignItems: 'flex-start',
  },
  reminderMessage: {
    fontSize: 14,
    fontWeight: '600',
    color: '#D5E8DF',
    textAlign: 'center',
  },
  medicineName: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.textInverse,
    textAlign: 'center',
  },
  medicineNameTablet: {
    fontSize: 34,
    textAlign: 'left',
  },
  dosageText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#BCE0D0',
    textAlign: 'center',
  },
  dosageTextTablet: {
    fontSize: 24,
    textAlign: 'left',
  },
  detailsCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginTop: SPACING.sm,
    gap: 8,
    ...SHADOWS.card,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  notesText: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
    marginTop: 2,
  },
  confirmBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  laterPanel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  laterTitle: {
    ...TYPOGRAPHY.h3,
    textAlign: 'center',
  },
  laterOptionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  laterOptionBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterOptionText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  laterCancelBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  laterCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  actionsGridTablet: {
    gap: SPACING.md,
  },
  actionBtn: {
    width: '47.5%',
    flexGrow: 1,
    minHeight: 62,
    borderRadius: RADIUS.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    ...SHADOWS.card,
  },
  actionBtnTablet: {
    minHeight: 68,
  },
  takenBtn: {
    backgroundColor: COLORS.primaryFill,

  },
  skipBtn: {
    backgroundColor: COLORS.dangerFill,
  },
  laterBtn: {
    backgroundColor: '#1565C0',
  },
  dismissBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1.25,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  actionText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textInverse,
    letterSpacing: 0.5,
  },
}));
