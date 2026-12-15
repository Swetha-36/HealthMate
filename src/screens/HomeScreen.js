import React, { useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  Droplet,
  HeartPulse,
  Pill,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { medicineService } from '../services/medicineService';
import { appointmentService } from '../services/appointmentService';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import HealthSummaryGrid from '../components/dashboard/HealthSummaryGrid';
import DoseScheduleCard from '../components/dashboard/DoseScheduleCard';
import QuickActionsRow from '../components/dashboard/QuickActionsRow';
import SectionHeader from '../components/common/SectionHeader';
import Card from '../components/common/Card';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';
import SnoozeModal from '../components/medicines/SnoozeModal';
import AppointmentDetailModal from '../components/appointments/AppointmentDetailModal';
import ConfirmModal from '../components/common/ConfirmModal';

export default function HomeScreen({ navigation }) {
  const {
    profile,
    medicines,
    todaySchedule,
    appointments,
    unreadNotificationsCount,
    notificationPermission,
    refreshAll,
    requestNotificationAccess,
  } = useAppData();

  const [refreshing, setRefreshing] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [deleteApptId, setDeleteApptId] = useState(null);

  const activeMedicines = medicines.filter((m) => m.status === 'Active');
  const takenTodayCount = todaySchedule.filter((d) => d.status === 'Taken').length;
  const pendingTodayCount = todaySchedule.filter(
    (d) =>
      d.status === 'Pending' ||
      d.status === 'Scheduled' ||
      d.status === 'Unconfirmed'
  ).length;

  const upcomingAppointments = appointments
    .filter((a) => a.status === 'Upcoming')
    .slice(0, 2);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  };

  const handleMarkDose = async (dose, status) => {
    try {
      await medicineService.recordDoseStatus({
        medicineId: dose.medicineId,
        medicineName: dose.medicineName,
        dosage: dose.dosage,
        date: dose.date,
        scheduledTime: dose.scheduledTime,
        status,
      });
      await refreshAll();
    } catch (err) {
      Alert.alert('Error', err.message || 'Could not update medicine status.');
    }
  };

  const handleSnoozeSelect = async (minutes) => {
    if (!snoozeDose) return;
    const dose = snoozeDose;
    setSnoozeDose(null);
    try {
      const result = await medicineService.snoozeDose(dose, minutes);
      await refreshAll();
      if (!result.reminderResult.permissionGranted) {
        Alert.alert(
          'Reminder Saved In-App',
          `Snoozed for ${minutes} minutes. Enable device notifications in Settings to receive an alert banner.`
        );
      }
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to set snooze reminder.');
    }
  };

  const handleUpdateApptStatus = async (id, status) => {
    await appointmentService.updateAppointmentStatus(id, status);
    setSelectedAppt(null);
    await refreshAll();
  };

  const handleConfirmDeleteAppt = async () => {
    if (!deleteApptId) return;
    await appointmentService.deleteAppointment(deleteApptId);
    setDeleteApptId(null);
    setSelectedAppt(null);
    await refreshAll();
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <DashboardHeader
        profile={profile}
        unreadCount={unreadNotificationsCount}
        onPressNotifications={() => navigation.navigate('Notifications')}
        onPressProfile={() => navigation.navigate('Profile')}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {!notificationPermission.granted ? (
          <PermissionBanner onRequestPermission={requestNotificationAccess} />
        ) : null}

        {/* A. Health Summary */}
        <View style={styles.section}>
          <SectionHeader
            title="Health Summary"
            actionLabel="Adherence History"
            onActionPress={() => navigation.navigate('MedicineHistory')}
          />
          <HealthSummaryGrid
            activeMedicinesCount={activeMedicines.length}
            scheduledTodayCount={todaySchedule.length}
            takenTodayCount={takenTodayCount}
            pendingTodayCount={pendingTodayCount}
          />
        </View>

        {/* B. Today's Medicine Schedule */}
        <View style={styles.section}>
          <SectionHeader
            title="Today's Medicine Schedule"
            actionLabel="All Medicines"
            onActionPress={() => navigation.navigate('Medicines')}
          />
          {todaySchedule.length === 0 ? (
            <EmptyState
              icon={<Pill size={24} color={COLORS.primary} />}
              title="No doses scheduled today"
              message="Add your active prescriptions to get timely daily medicine reminders."
              actionTitle="Add Medicine"
              onAction={() => navigation.navigate('AddMedicine')}
            />
          ) : (
            todaySchedule.map((dose) => (
              <DoseScheduleCard
                key={dose.doseKey}
                dose={dose}
                onMarkTaken={() => handleMarkDose(dose, 'Taken')}
                onMarkSkipped={() => handleMarkDose(dose, 'Skipped')}
                onRemindLater={() => setSnoozeDose(dose)}
                onPressMedicine={() =>
                  navigation.navigate('MedicineDetails', {
                    medicineId: dose.medicineId,
                  })
                }
              />
            ))
          )}
        </View>

        {/* C. Upcoming Appointments */}
        <View style={styles.section}>
          <SectionHeader
            title="Upcoming Appointments"
            actionLabel="View All"
            onActionPress={() => navigation.navigate('Appointments')}
          />
          {upcomingAppointments.length === 0 ? (
            <EmptyState
              icon={<Calendar size={24} color={COLORS.primary} />}
              title="No upcoming appointments"
              message="Keep track of upcoming doctor visits and clinic follow-ups."
              actionTitle="Add Appointment"
              onAction={() => navigation.navigate('Appointments', { openAdd: true })}
            />
          ) : (
            upcomingAppointments.map((appt) => (
              <Card key={appt.id} style={styles.apptCard}>
                <View style={styles.apptHeader}>
                  <View style={styles.apptInfo}>
                    <Text style={TYPOGRAPHY.h3}>{appt.doctorName}</Text>
                    <Text style={styles.apptClinic}>{appt.hospitalName}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setSelectedAppt(appt)}
                    style={styles.apptDetailBtn}
                    accessibilityRole="button"
                  >
                    <Text style={styles.apptDetailBtnText}>View Details</Text>
                    <ChevronRight size={15} color={COLORS.primary} />
                  </TouchableOpacity>
                </View>
                <View style={styles.apptFooter}>
                  <View style={styles.apptMeta}>
                    <Calendar size={14} color={COLORS.primary} />
                    <Text style={styles.apptMetaText}>
                      {formatDisplayDate(appt.date)}
                    </Text>
                  </View>
                  <View style={styles.apptMeta}>
                    <Clock size={14} color={COLORS.secondaryDark} />
                    <Text style={styles.apptMetaText}>
                      {formatTime12h(appt.time)}
                    </Text>
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>

        {/* D. Quick Actions */}
        <View style={styles.section}>
          <SectionHeader title="Quick Actions" />
          <QuickActionsRow
            onAddMedicine={() => navigation.navigate('AddMedicine')}
            onUploadReport={() =>
              navigation.navigate('HealthRecords', { openUpload: true })
            }
            onViewProfile={() => navigation.navigate('Profile')}
            onEmergencyCard={() => navigation.navigate('EmergencyCard')}
          />
        </View>

        {/* E. Health Overview */}
        <View style={styles.section}>
          <SectionHeader
            title="Health Overview"
            actionLabel="Edit Profile"
            onActionPress={() => navigation.navigate('EditProfile')}
          />
          <Card>
            <View style={styles.overviewRow}>
              <View style={[styles.overviewIcon, { backgroundColor: COLORS.dangerBg }]}>
                <Droplet size={18} color={COLORS.danger} />
              </View>
              <View style={styles.overviewText}>
                <Text style={styles.overviewLabel}>Blood Group</Text>
                <Text style={styles.overviewValue}>
                  {profile?.bloodGroup || 'Not specified'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.overviewRow}>
              <View style={[styles.overviewIcon, { backgroundColor: COLORS.warningBg }]}>
                <AlertTriangle size={18} color={COLORS.warning} />
              </View>
              <View style={styles.overviewText}>
                <Text style={styles.overviewLabel}>Known Allergies</Text>
                <Text style={styles.overviewValue}>
                  {profile?.allergies || 'None recorded'}
                </Text>
              </View>
            </View>

            <View style={styles.divider} />

            <View style={styles.overviewRow}>
              <View style={[styles.overviewIcon, { backgroundColor: COLORS.primaryLight }]}>
                <HeartPulse size={18} color={COLORS.primary} />
              </View>
              <View style={styles.overviewText}>
                <Text style={styles.overviewLabel}>Existing Health Conditions</Text>
                <Text style={styles.overviewValue}>
                  {profile?.conditions || 'None recorded'}
                </Text>
              </View>
            </View>
          </Card>
        </View>
      </ScrollView>

      <SnoozeModal
        visible={Boolean(snoozeDose)}
        dose={snoozeDose}
        onSelectDelay={handleSnoozeSelect}
        onCancel={() => setSnoozeDose(null)}
      />

      <AppointmentDetailModal
        visible={Boolean(selectedAppt)}
        appointment={selectedAppt}
        onClose={() => setSelectedAppt(null)}
        onMarkCompleted={() =>
          handleUpdateApptStatus(selectedAppt.id, 'Completed')
        }
        onMarkCancelled={() =>
          handleUpdateApptStatus(selectedAppt.id, 'Cancelled')
        }
        onDelete={() => setDeleteApptId(selectedAppt.id)}
      />

      <ConfirmModal
        visible={Boolean(deleteApptId)}
        title="Delete Appointment"
        message="Are you sure you want to remove this appointment record?"
        confirmLabel="Delete"
        onConfirm={handleConfirmDeleteAppt}
        onCancel={() => setDeleteApptId(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scrollContent: {
    backgroundColor: COLORS.background,
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  section: {
    marginBottom: SPACING.xl,
  },
  apptCard: {
    marginBottom: SPACING.md,
  },
  apptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  apptInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  apptClinic: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  apptDetailBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  apptDetailBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginRight: 2,
  },
  apptFooter: {
    flexDirection: 'row',
    gap: 16,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  apptMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  apptMetaText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  overviewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  overviewIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  overviewText: {
    flex: 1,
  },
  overviewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  overviewValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.md,
  },
});
