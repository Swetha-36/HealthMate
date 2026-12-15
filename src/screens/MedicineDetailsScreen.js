import React, { useState } from 'react';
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
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { medicineService } from '../services/medicineService';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import ScreenHeader from '../components/common/ScreenHeader';
import Card from '../components/common/Card';
import Badge from '../components/common/Badge';
import Button from '../components/common/Button';
import ConfirmModal from '../components/common/ConfirmModal';
import DoseScheduleCard from '../components/dashboard/DoseScheduleCard';
import SnoozeModal from '../components/medicines/SnoozeModal';

export default function MedicineDetailsScreen({ navigation, route }) {
  const { medicines, todaySchedule, refreshAll } = useAppData();
  const medicineId = route?.params?.medicineId;
  const medicine = medicines.find((m) => m.id === medicineId);

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);

  if (!medicine) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <ScreenHeader title="Medicine Details" onBack={() => navigation.goBack()} />
        <View style={styles.notFound}>
          <Text style={TYPOGRAPHY.h3}>Medicine record not found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const todaysDosesForMed = todaySchedule.filter(
    (d) => d.medicineId === medicine.id
  );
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

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScreenHeader
        title="Medicine Details"
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('AddMedicine', { medicineId: medicine.id })
            }
            style={styles.editBtn}
          >
            <Edit3 size={16} color={COLORS.primary} />
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Card style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.iconBox}>
              <Pill size={24} color={COLORS.primary} />
            </View>
            <View style={styles.heroMeta}>
              <Text style={TYPOGRAPHY.h2}>{medicine.name}</Text>
              <Text style={styles.dosage}>
                {medicine.dosage} • {medicine.type}
              </Text>
            </View>
            <Badge label={medicine.status} />
          </View>

          <View style={styles.badgeRow}>
            <View style={styles.tag}>
              <Text style={styles.tagText}>{medicine.category}</Text>
            </View>
            <View style={styles.tag}>
              <Text style={styles.tagText}>{medicine.frequency}</Text>
            </View>
          </View>
        </Card>

        <Text style={styles.sectionTitle}>Schedule & Instructions</Text>
        <Card style={styles.card}>
          <View style={styles.detailRow}>
            <Clock size={17} color={COLORS.primary} />
            <View style={styles.detailText}>
              <Text style={styles.detailLabel}>Daily Timings</Text>
              <Text style={styles.detailValue}>
                {(medicine.timings || []).map(formatTime12h).join(', ')}
              </Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Utensils size={17} color={COLORS.secondaryDark} />
            <View style={styles.detailText}>
              <Text style={styles.detailLabel}>Food Instructions</Text>
              <Text style={styles.detailValue}>{medicine.foodInstruction}</Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Calendar size={17} color={COLORS.primary} />
            <View style={styles.detailText}>
              <Text style={styles.detailLabel}>Course Duration</Text>
              <Text style={styles.detailValue}>
                {formatDisplayDate(medicine.startDate)} —{' '}
                {medicine.endDate ? formatDisplayDate(medicine.endDate) : 'Ongoing'}
              </Text>
            </View>
          </View>

          <View style={styles.detailRow}>
            <Bell size={17} color={COLORS.primary} />
            <View style={styles.detailText}>
              <Text style={styles.detailLabel}>Scheduled Reminders</Text>
              <Text style={styles.detailValue}>
                {isActive
                  ? `${medicine.notificationIds?.length || 0} active device reminder(s)`
                  : 'Reminders cancelled (discontinued)'}
              </Text>
            </View>
          </View>

          {medicine.instructions ? (
            <View style={styles.detailRow}>
              <FileText size={17} color={COLORS.textSecondary} />
              <View style={styles.detailText}>
                <Text style={styles.detailLabel}>Additional Instructions</Text>
                <Text style={styles.detailValue}>{medicine.instructions}</Text>
              </View>
            </View>
          ) : null}

          {medicine.prescriptionAttachment ? (
            <TouchableOpacity
              onPress={handleOpenAttachment}
              style={styles.attachmentBtn}
            >
              <Paperclip size={16} color={COLORS.primary} />
              <Text style={styles.attachmentText}>
                View Prescription: {medicine.prescriptionAttachment.name}
              </Text>
            </TouchableOpacity>
          ) : null}
        </Card>

        {isActive && todaysDosesForMed.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>{"Today's Doses"}</Text>
            {todaysDosesForMed.map((dose) => (
              <DoseScheduleCard
                key={dose.doseKey}
                dose={dose}
                onMarkTaken={() => handleMarkDose(dose, 'Taken')}
                onMarkSkipped={() => handleMarkDose(dose, 'Skipped')}
                onRemindLater={() => setSnoozeDose(dose)}
                onPressMedicine={() => {}}
              />
            ))}
          </>
        ) : null}

        <View style={styles.actionsWrap}>
          <Button
            title={isActive ? 'Discontinue Medicine' : 'Reactivate Medicine'}
            variant={isActive ? 'outlineDanger' : 'secondary'}
            icon={
              <Power
                size={17}
                color={isActive ? COLORS.danger : COLORS.textInverse}
              />
            }
            onPress={() => setConfirmVisible(true)}
          />
        </View>
      </ScrollView>

      <ConfirmModal
        visible={confirmVisible}
        title={isActive ? 'Discontinue Medicine?' : 'Reactivate Medicine?'}
        message={
          isActive
            ? `Discontinuing ${medicine.name} will cancel its scheduled reminders while keeping your past intake history.`
            : `Reactivating ${medicine.name} will add it back to your daily schedule and re-enable reminders.`
        }
        confirmLabel={isActive ? 'Discontinue' : 'Reactivate'}
        confirmVariant={isActive ? 'danger' : 'secondary'}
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

const styles = StyleSheet.create({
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
    backgroundColor: COLORS.primarySoft,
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
  heroCard: {
    marginBottom: SPACING.xl,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  heroMeta: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  dosage: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: SPACING.md,
  },
  tag: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: SPACING.sm,
    marginLeft: 2,
  },
  card: {
    marginBottom: SPACING.xl,
    gap: SPACING.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  detailText: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textPrimary,
    marginTop: 2,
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
    marginTop: SPACING.sm,
  },
});
