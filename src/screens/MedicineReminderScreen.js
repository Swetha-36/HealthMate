import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pill } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  extractTabletQuantity,
  getMedicinePhotoUri,
  medicineReminderService,
} from '../services/medicineReminderService';
import { toLocalDateString } from '../utils/dateUtils';

export default function MedicineReminderScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const {
    medicineId,
    scheduledTime: paramTime,
    scheduledDate: paramDate,
  } = route.params || {};

  const { medicines, refreshAll } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const medicine =
    medicines.find((m) => m.id === medicineId) ||
    medicines.find((m) => m.status === 'Active') ||
    medicines[0] ||
    null;

  const scheduledDate = paramDate || toLocalDateString(new Date());
  const scheduledTime = paramTime || medicine?.timings?.[0] || '08:00';

  const [reminderRecord, setReminderRecord] = useState(null);
  const [snoozeMinutes, setSnoozeMinutes] = useState(15);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      const loadedSettings = await medicineReminderService.getSettings();
      if (!active) return;
      setSnoozeMinutes(loadedSettings.snoozeMinutes || 15);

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

  const handleTaken = async () => {
    if (!medicine || busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    try {
      const target = await resolveTargetReminder();
      await medicineReminderService.markReminderTaken(target);
      await refreshAll();
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not mark dose as taken.');
      setBusyAction(false);
    }
  };

  const handleSkip = async () => {
    if (!medicine || busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    try {
      const target = await resolveTargetReminder();
      await medicineReminderService.markReminderSkipped(target);
      await refreshAll();
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not skip dose.');
      setBusyAction(false);
    }
  };

  const handleRemindMeLater = async () => {
    if (!medicine || busyAction) return;
    setBusyAction(true);
    medicineReminderService.stopAlertFeedback();
    try {
      const target = await resolveTargetReminder();
      await medicineReminderService.snoozeReminder(target, snoozeMinutes);
      await refreshAll();
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not snooze reminder.');
      setBusyAction(false);
    }
  };

  const photoUri = getMedicinePhotoUri(medicine);
  const quantityText = medicine
    ? medicine.quantity || extractTabletQuantity(medicine.dosage, medicine.type)
    : '1 tablet';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={[styles.container, isWide && styles.containerWide]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Medicine Display */}
        <View style={styles.medicineSection}>
          <View style={styles.photoCard}>
            {photoUri ? (
              <Image
                source={{ uri: photoUri }}
                style={styles.tabletPhoto}
                resizeMode="cover"
                accessibilityLabel={`Photo of ${medicine?.name || 'medicine'}`}
              />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Pill size={72} color={COLORS.primary} />
              </View>
            )}
          </View>

          <Text style={styles.medicineName}>
            {medicine?.name || 'Medicine Reminder'}
          </Text>
          <Text style={styles.quantityText}>Take {quantityText}</Text>
        </View>

        {/* 2. Three Action Buttons */}
        <View style={styles.buttonsSection}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={busyAction || !medicine}
            onPress={handleTaken}
            accessibilityRole="button"
            accessibilityLabel="Taken"
            style={[styles.actionBtn, styles.takenBtn]}
          >
            <Text style={styles.actionBtnText}>TAKEN</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={busyAction || !medicine}
            onPress={handleSkip}
            accessibilityRole="button"
            accessibilityLabel="Skip"
            style={[styles.actionBtn, styles.skipBtn]}
          >
            <Text style={styles.actionBtnText}>SKIP</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            disabled={busyAction || !medicine}
            onPress={handleRemindMeLater}
            accessibilityRole="button"
            accessibilityLabel="Remind Me Later"
            style={[styles.actionBtn, styles.snoozeBtn]}
          >
            <Text style={styles.actionBtnText}>REMIND ME LATER</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xxl,
    gap: SPACING.xxxl,
  },
  containerWide: {
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  medicineSection: {
    alignItems: 'center',
    width: '100%',
  },
  photoCard: {
    width: 180,
    height: 180,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.surface,
    borderWidth: 2,
    borderColor: COLORS.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xl,
    ...SHADOWS.elevated,
  },
  tabletPhoto: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholder: {
    width: '100%',
    height: '100%',
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medicineName: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  quantityText: {
    fontSize: 20,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  buttonsSection: {
    width: '100%',
    gap: SPACING.md,
  },
  actionBtn: {
    width: '100%',
    minHeight: 60,
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xl,
    ...SHADOWS.card,
  },
  takenBtn: {
    backgroundColor: COLORS.primaryFill,
  },
  skipBtn: {
    backgroundColor: COLORS.dangerFill,
  },
  snoozeBtn: {
    backgroundColor: COLORS.navyPrimary,
  },
  actionBtnText: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.textInverse,
    letterSpacing: 0.6,
  },
}));
