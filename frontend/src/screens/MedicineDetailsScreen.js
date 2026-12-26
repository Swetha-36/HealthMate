import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Sharing from 'expo-sharing';
import {
  Bell,
  Calendar,
  Clock,
  Edit3,
  FileText,
  Paperclip,
  Pill,
  Power,
  Utensils,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useToast } from '../contexts/ToastContext';
import { medicineService } from '../services/medicineService';
import { formatDisplayDate, formatTime12h, toLocalDateString } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';
import SecondaryButton from '../components/common/SecondaryButton';
import PrimaryButton from '../components/common/PrimaryButton';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import TimelineItem from '../components/dashboard/TimelineItem';
import SnoozeModal from '../components/medicines/SnoozeModal';
import RefillBadge from '../components/medicines/RefillBadge';

export default function MedicineDetailsScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { medicines, todaySchedule, refreshAll } = useAppData();
  const { showToast } = useToast();
  const medicineId = route?.params?.medicineId;
  const primaryMed = medicines.find((m) => m.id === medicineId);
  const [familyMed, setFamilyMed] = useState(null);
  const [familyTodayDoses, setFamilyTodayDoses] = useState([]);
  const medicine = primaryMed || familyMed;

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [refilling, setRefilling] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);
  const [historyStats, setHistoryStats] = useState(null);

  const handleRefillStock = async () => {
    if (!medicine) return;
    setRefilling(true);
    try {
      const updated = await medicineService.restockMedicine(medicine.id, { addCount: 30 });
      if (!primaryMed) setFamilyMed(updated);
      await refreshAll();
      showToast({
        type: 'success',
        title: 'Restocked +30 doses',
        message: `${medicine.name} now has ${updated?.pillsRemaining ?? ''} left.`,
      });
    } catch (err) {
      showToast({
        type: 'danger',
        title: 'Refill failed',
        message: err.message || 'Could not update stock.',
      });
    } finally {
      setRefilling(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function loadDetails() {
      if (!medicineId) return;
      const resolved = primaryMed || (await medicineService.getMedicineById(medicineId));
      if (!active) return;
      if (!primaryMed) {
        setFamilyMed(resolved);
      }
      if (resolved && resolved.patientId && resolved.patientId !== 'patient_primary') {
        const sched = await medicineService.getScheduleForDate(toLocalDateString(new Date()), {
          patientId: resolved.patientId,
        });
        if (active) {
          setFamilyTodayDoses(sched.filter((d) => d.medicineId === resolved.id));
        }
      }
      const statsRes = await medicineService.getMedicineHistoryStats(medicineId, 14);
      if (active) setHistoryStats(statsRes);
    }
    loadDetails();
    return () => {
      active = false;
    };
  }, [medicineId, primaryMed, medicines, todaySchedule]);

  if (!medicine) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Medicine Details" onBack={() => navigation.goBack()} />
        <View style={styles.notFound}>
          <Text style={TYPOGRAPHY.h3}>Medicine record not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const todaysDosesForMed =
    medicine.patientId && medicine.patientId !== 'patient_primary'
      ? familyTodayDoses
      : todaySchedule.filter((d) => d.medicineId === medicine.id);
  const isActive = medicine.status === 'Active';

  const handleToggleStatus = async () => {
    setProcessing(true);
    try {
      if (isActive) {
        await medicineService.discontinueMedicine(medicine.id);
      } else {
        await medicineService.reactivateMedicine(medicine.id);
      }
      setConfirmVisible(false);
      await refreshAll();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not update medicine status.');
    } finally {
      setProcessing(false);
    }
  };

  const handleMarkDose = async (dose, status) => {
    await medicineService.recordDoseStatus({
      patientId: medicine.patientId || 'patient_primary',
      medicineId: dose.medicineId,
      medicineName: dose.medicineName,
      dosage: dose.dosage,
      date: dose.date,
      scheduledTime: dose.scheduledTime,
      status,
    });
    await refreshAll();
  };

  const handleSnoozeSelect = async (minutes) => {
    if (!snoozeDose) return;
    const target = snoozeDose;
    setSnoozeDose(null);
    await medicineService.snoozeDose(target, minutes);
    await refreshAll();
  };

  const handleOpenAttachment = async () => {
    const uri = medicine.prescriptionAttachment?.uri;
    if (!uri) return;
    try {
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri);
      } else {
        Alert.alert('Attached File', medicine.prescriptionAttachment.name);
      }
    } catch (err) {
      Alert.alert('Cannot Open File', err.message || 'File unavailable.');
    }
  };

  const stats = historyStats?.summary || {
    taken: 0,
    skipped: 0,
    missed: 0,
    adherencePercentage: 0,
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline={`${medicine.category} • ${medicine.type}`}
        title={medicine.name}
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('AddMedicine', { medicineId: medicine.id })
            }
            style={styles.editBtn}
            accessibilityRole="button"
          >
            <Edit3 size={ICON_SIZES.sm} color={COLORS.primary} />
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Clinical Prescription Header Banner */}
        <View style={styles.rxBanner}>
          <View style={styles.rxIconBox}>
            <Pill size={ICON_SIZES.lg} color={COLORS.primary} />
          </View>
          <View style={styles.rxBannerMeta}>
            <Text style={styles.rxDosage}>{medicine.dosage}</Text>
            <Text style={styles.rxFrequency}>{medicine.frequency}</Text>
          </View>
          <StatusBadge label={medicine.status} showDot />
        </View>

        {/* 2-Column Specification Sheet */}
        <View style={styles.specCard}>
          <View style={styles.specGrid}>
            <View style={[styles.specCell, styles.specBorderRight, styles.specBorderBottom]}>
              <View style={styles.specHeader}>
                <Clock size={14} color={COLORS.primary} />
                <Text style={styles.specLabel}>Daily Schedule</Text>
              </View>
              <Text style={styles.specValue}>
                {(medicine.timings || []).map(formatTime12h).join(', ')}
              </Text>
            </View>
            <View style={[styles.specCell, styles.specBorderBottom]}>
              <View style={styles.specHeader}>
                <Utensils size={14} color={COLORS.secondaryDark} />
                <Text style={styles.specLabel}>Dosage Timing</Text>
              </View>
              <Text style={styles.specValue}>{medicine.foodInstruction}</Text>
            </View>
            <View style={[styles.specCell, styles.specBorderRight]}>
              <View style={styles.specHeader}>
                <Calendar size={14} color={COLORS.primary} />
                <Text style={styles.specLabel}>Course Dates</Text>
              </View>
              <Text style={styles.specValue}>
                {formatDisplayDate(medicine.startDate)} →{' '}
                {medicine.endDate ? formatDisplayDate(medicine.endDate) : 'Ongoing'}
              </Text>
            </View>
            <View style={styles.specCell}>
              <View style={styles.specHeader}>
                <Bell size={14} color={COLORS.primary} />
                <Text style={styles.specLabel}>Reminders</Text>
              </View>
              <Text style={styles.specValue}>
                {isActive
                  ? `${medicine.notificationIds?.length || 0} active alert(s)`
                  : 'Paused'}
              </Text>
            </View>
          </View>

          {medicine.instructions ? (
            <View style={styles.notesBand}>
              <FileText size={15} color={COLORS.textSecondary} />
              <Text style={styles.notesText}>{medicine.instructions}</Text>
            </View>
          ) : null}
          {medicine.pillsRemaining !== null && medicine.pillsRemaining !== undefined ? (
            <View style={styles.stockBand}>
              <RefillBadge
                medicine={medicine}
                onRefill={isActive ? handleRefillStock : null}
                onOrderRefill={
                  isActive
                    ? () => navigation.navigate('Pharmacy', { preloadMedicine: medicine })
                    : null
                }
                loading={refilling}
              />
            </View>
          ) : null}
        </View>

        {/* Today's Doses */}
        {isActive && todaysDosesForMed.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{"Today's Schedule"}</Text>
            {todaysDosesForMed.map((dose, idx) => (
              <TimelineItem
                key={dose.doseKey}
                dose={dose}
                isLast={idx === todaysDosesForMed.length - 1}
                onMarkTaken={() => handleMarkDose(dose, 'Taken')}
                onMarkSkipped={() => handleMarkDose(dose, 'Skipped')}
                onRemindLater={() => setSnoozeDose(dose)}
                onPressMedicine={() => {}}
              />
            ))}
          </View>
        ) : null}

        {/* Adherence Statistics (14-day) */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>14-Day Adherence Statistics</Text>
          <Card>
            <View style={styles.adherenceRow}>
              <View style={styles.adherenceMetric}>
                <Text style={[styles.adherenceBig, { color: COLORS.primary }]}>
                  {stats.adherencePercentage}%
                </Text>
                <Text style={styles.adherenceLabel}>Adherence Rate</Text>
              </View>
              <View style={styles.adherenceMetric}>
                <Text style={styles.adherenceBig}>{stats.taken}</Text>
                <Text style={styles.adherenceLabel}>Taken</Text>
              </View>
              <View style={styles.adherenceMetric}>
                <Text style={styles.adherenceBig}>{stats.skipped}</Text>
                <Text style={styles.adherenceLabel}>Skipped</Text>
              </View>
              <View style={styles.adherenceMetric}>
                <Text style={[styles.adherenceBig, { color: COLORS.danger }]}>
                  {stats.missed}
                </Text>
                <Text style={styles.adherenceLabel}>Missed</Text>
              </View>
            </View>
          </Card>
        </View>

        {/* Recent Medicine History */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Dose History</Text>
          {historyStats?.logs && historyStats.logs.length > 0 ? (
            <View style={styles.historyListCard}>
              {historyStats.logs.slice(0, 6).map((log, i) => (
                <View
                  key={log.doseKey}
                  style={[
                    styles.historyRow,
                    i < Math.min(historyStats.logs.length, 6) - 1 &&
                      styles.historyBorder,
                  ]}
                >
                  <View>
                    <Text style={TYPOGRAPHY.bodyMedium}>
                      {formatDisplayDate(log.date)}
                    </Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {formatTime12h(log.scheduledTime)}
                    </Text>
                  </View>
                  <StatusBadge
                    label={log.status === 'Scheduled' ? 'Upcoming' : log.status}
                    showDot
                  />
                </View>
              ))}
            </View>
          ) : (
            <Card>
              <Text style={TYPOGRAPHY.body}>
                No dose history recorded for this medicine yet.
              </Text>
            </Card>
          )}
        </View>

        {/* Prescription Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Prescription Information</Text>
          <Card>
            {medicine.prescriptionAttachment ? (
              <TouchableOpacity
                onPress={handleOpenAttachment}
                style={styles.attachmentBtn}
              >
                <Paperclip size={16} color={COLORS.primary} />
                <Text style={styles.attachmentText}>
                  Open Attached Rx: {medicine.prescriptionAttachment.name}
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={TYPOGRAPHY.body}>
                No prescription document attached. Tap Edit to attach a file.
              </Text>
            )}
          </Card>
        </View>

        {/* Actions */}
        <View style={styles.actionsWrap}>
          {isActive ? (
            <SecondaryButton
              title="Discontinue Medicine"
              variant="outlineDanger"
              icon={<Power size={17} color={COLORS.danger} />}
              onPress={() => setConfirmVisible(true)}
            />
          ) : (
            <PrimaryButton
              title="Reactivate Medicine"
              icon={<Power size={17} color={COLORS.textInverse} />}
              onPress={() => setConfirmVisible(true)}
            />
          )}
        </View>
      </ScrollView>

      <ConfirmationDialog
        visible={confirmVisible}
        title={isActive ? 'Discontinue Medicine?' : 'Reactivate Medicine?'}
        message={
          isActive
            ? `Discontinuing ${medicine.name} cancels future reminders while keeping your intake history.`
            : `Reactivating ${medicine.name} restores daily reminders and adds it back to your schedule.`
        }
        confirmLabel={isActive ? 'Discontinue' : 'Reactivate'}
        confirmVariant={isActive ? 'danger' : 'primary'}
        loading={processing}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmVisible(false)}
      />

      <SnoozeModal
        visible={Boolean(snoozeDose)}
        dose={snoozeDose}
        onSelectDelay={handleSnoozeSelect}
        onCancel={() => setSnoozeDose(null)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    gap: 5,
  },
  editBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  rxBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    ...SHADOWS.card,
  },
  rxIconBox: {
    width: 46,
    height: 46,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  rxBannerMeta: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  rxDosage: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  rxFrequency: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  specCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: 'hidden',
    marginBottom: SPACING.xl,
    ...SHADOWS.card,
  },
  specGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  specCell: {
    width: '50%',
    padding: SPACING.md,
  },
  specBorderRight: {
    borderRightWidth: 1,
    borderRightColor: COLORS.borderLight,
  },
  specBorderBottom: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  specHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  specLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  specValue: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  notesBand: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.background,
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  notesText: {
    flex: 1,
    ...TYPOGRAPHY.body,
    fontSize: 13,
  },
  stockBand: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    backgroundColor: COLORS.surfaceSubtle,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  section: {
    marginBottom: SPACING.xl,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: SPACING.sm,
    marginLeft: 2,
  },
  adherenceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  adherenceMetric: {
    flex: 1,
    alignItems: 'center',
  },
  adherenceBig: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  adherenceLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 3,
  },
  historyListCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.card,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  historyBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  attachmentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  attachmentText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  actionsWrap: {
    marginTop: SPACING.xs,
  },
}));
