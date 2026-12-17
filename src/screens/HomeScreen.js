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
import Svg, { Path } from 'react-native-svg';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Droplet,
  HeartPulse,
  Info,
  Pill,
  Users,
  Video,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { COLORS, ICON_SIZES, LAYER_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { medicineService } from '../services/medicineService';
import { appointmentService } from '../services/appointmentService';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import HealthMetric from '../components/dashboard/HealthMetric';
import TimelineItem from '../components/dashboard/TimelineItem';
import QuickActionsRow from '../components/dashboard/QuickActionsRow';
import SectionHeader from '../components/common/SectionHeader';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';
import SnoozeModal from '../components/medicines/SnoozeModal';
import AppointmentDetailModal from '../components/appointments/AppointmentDetailModal';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import ConfirmationDialog from '../components/common/ConfirmationDialog';

export default function HomeScreen({ navigation }) {
  const {
    profile,
    medicines,
    todaySchedule,
    appointments,
    documents,
    familySnapshot,
    unreadNotificationsCount,
    notificationPermission,
    refreshAll,
    requestNotificationAccess,
  } = useAppData();

  const [refreshing, setRefreshing] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [deleteApptId, setDeleteApptId] = useState(null);
  const depthEnabled = isVisualDepthEnabled();

  const activeMedicines = medicines.filter((m) => m.status === 'Active');
  const takenTodayCount = todaySchedule.filter((d) => d.status === 'Taken').length;
  const pendingTodayCount = todaySchedule.filter(
    (d) =>
      d.status === 'Pending' ||
      d.status === 'Scheduled' ||
      d.status === 'Unconfirmed'
  ).length;

  const progressPct =
    todaySchedule.length > 0
      ? Math.round((takenTodayCount / todaySchedule.length) * 100)
      : 0;

  const upcomingAppointments = appointments
    .filter((a) => a.status === 'Upcoming')
    .slice(0, 2);

  const hasDemoRecords =
    documents.some((d) => d.isSample) || profile?.id === 'patient_primary';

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
        style={styles.scrollView}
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

        {/* A. Daily Health Overview (compact editorial strip) */}
        <View style={styles.section}>
          <SectionHeader
            title="Daily Health Overview"
            actionLabel="Adherence"
            onActionPress={() => navigation.navigate('MedicineHistory')}
          />
          <View style={[styles.overviewStack, depthEnabled && styles.overviewStackDepth]}>
            {depthEnabled ? (
              <>
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={styles.overviewPlateMint}
                />
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={styles.overviewPlateTeal}
                />
              </>
            ) : null}
            <View style={[styles.overviewStrip, depthEnabled && LAYER_STYLES.overview]}>
              {depthEnabled ? (
                <View
                  pointerEvents="none"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={styles.overviewWaveClip}
                >
                  <Svg width="100%" height="100%" viewBox="0 0 360 140" preserveAspectRatio="none">
                    <Path
                      d="M 40 148 Q 185 112 248 122 T 376 52"
                      fill="none"
                      stroke={COLORS.overviewWave}
                      strokeWidth="1.2"
                    />
                    <Path
                      d="M 55 156 Q 192 124 252 132 T 380 66"
                      fill="none"
                      stroke={COLORS.overviewWave}
                      strokeWidth="1.1"
                    />
                    <Path
                      d="M 70 164 Q 198 136 256 142 T 384 80"
                      fill="none"
                      stroke={COLORS.overviewWave}
                      strokeWidth="1"
                    />
                  </Svg>
                </View>
              ) : null}
              <View style={styles.metricsRow}>
                <HealthMetric
                  label="Active Meds"
                  value={activeMedicines.length}
                  accentColor={COLORS.textOnDark}
                  labelColor={COLORS.textMutedOnDark}
                  dividerColor={COLORS.navyMuted}
                  showDivider
                />
                <HealthMetric
                  label="Today's Doses"
                  value={todaySchedule.length}
                  accentColor={COLORS.textOnDark}
                  labelColor={COLORS.textMutedOnDark}
                  dividerColor={COLORS.navyMuted}
                  showDivider
                />
                <HealthMetric
                  label="Taken"
                  value={takenTodayCount}
                  accentColor={COLORS.tealProgress}
                  labelColor={COLORS.textMutedOnDark}
                  dividerColor={COLORS.navyMuted}
                  showDivider
                />
                <HealthMetric
                  label="Pending"
                  value={pendingTodayCount}
                  accentColor={pendingTodayCount > 0 ? COLORS.warningBg : COLORS.textMutedOnDark}
                  labelColor={COLORS.textMutedOnDark}
                />
              </View>
              <View style={styles.progressTrackWrap}>
                <View style={styles.progressTrack}>
                  <View
                    style={[styles.progressFill, { width: `${progressPct}%` }]}
                  />
                </View>
                <Text style={styles.progressLabel}>
                  {progressPct}% of today&apos;s schedule completed
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* E. Quick Actions */}
        <View style={styles.section}>
          <QuickActionsRow
            onAddMedicine={() => navigation.navigate('AddMedicine')}
            onUploadReport={() =>
              navigation.navigate('HealthRecords', { openUpload: true })
            }
            onViewAppointments={() => navigation.navigate('Appointments')}
            onEmergencyCard={() => navigation.navigate('EmergencyCard')}
          />

          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => navigation.navigate('FamilyHub')}
            accessibilityRole="button"
            accessibilityLabel="Open Family Hub"
            style={[styles.familyHubBanner, depthEnabled && LAYER_STYLES.card]}
          >
            <View style={[styles.familyHubIcon, depthEnabled && LAYER_STYLES.tileMint]}>
              <Users size={18} color={COLORS.primary} />
            </View>
            <View style={styles.familyHubBody}>
              <Text style={TYPOGRAPHY.h3}>Family Hub</Text>
              <Text style={styles.familyHubSub} numberOfLines={1}>
                {familySnapshot?.summary?.memberCount || 0} members •{' '}
                {familySnapshot?.summary?.alertsCount || 0} care alerts
              </Text>
            </View>
            <View style={[styles.apptActionPill, depthEnabled && LAYER_STYLES.btnSoftMint]}>
              <Text style={styles.apptActionText}>Open</Text>
              <ChevronRight size={14} color={COLORS.primary} />
            </View>
          </TouchableOpacity>
        </View>

        {/* B. Medication Schedule (Clinical Timeline) */}
        <View style={styles.section}>
          <SectionHeader
            title="Medication Schedule"
            subtitle="Today's timeline"
            actionLabel="All Medicines"
            onActionPress={() => navigation.navigate('Medicines')}
          />
          {todaySchedule.length === 0 ? (
            <EmptyState
              icon={<Pill size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No doses scheduled today"
              message="Add your active prescriptions to see your daily timeline and receive reminders."
              actionTitle="Add Medicine"
              onAction={() => navigation.navigate('AddMedicine')}
            />
          ) : (
            <View style={styles.timelineWrap}>
              {todaySchedule.map((dose, idx) => (
                <TimelineItem
                  key={dose.doseKey}
                  dose={dose}
                  isLast={idx === todaySchedule.length - 1}
                  onMarkTaken={() => handleMarkDose(dose, 'Taken')}
                  onMarkSkipped={() => handleMarkDose(dose, 'Skipped')}
                  onRemindLater={() => setSnoozeDose(dose)}
                  onPressMedicine={() =>
                    navigation.navigate('MedicineDetails', {
                      medicineId: dose.medicineId,
                    })
                  }
                />
              ))}
            </View>
          )}
        </View>

        {/* C. Upcoming Appointments */}
        <View style={styles.section}>
          <SectionHeader
            title="Upcoming Appointments"
            actionLabel="View All"
            onActionPress={() =>
              navigation.navigate('Appointments', {
                initialSection: 'myAppointments',
              })
            }
          />
          {upcomingAppointments.length === 0 ? (
            <EmptyState
              icon={<Calendar size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No upcoming appointments"
              message="Discover specialists and book In-Person or Video Consultations."
              actionTitle="Find a Doctor"
              onAction={() => navigation.navigate('Appointments', { openAdd: true })}
            />
          ) : (
            <View style={[styles.apptListCard, depthEnabled && LAYER_STYLES.card]}>
              {upcomingAppointments.map((appt, index) => {
                const isVideo = appt.consultationType === 'Video';
                const videoStatus = appointmentService.isVideoJoinEligible(appt);
                return (
                  <TouchableOpacity
                    key={appt.id}
                    activeOpacity={0.8}
                    onPress={() => setSelectedAppt(appt)}
                    accessibilityRole="button"
                    style={[
                      styles.apptRow,
                      index < upcomingAppointments.length - 1 && styles.apptRowBorder,
                    ]}
                  >
                    <DoctorAvatar
                      doctorId={appt.doctorId}
                      name={appt.doctorName}

                      size={44}

                      style={styles.apptDoctorAvatar}
                    />
                    <View style={styles.apptInfo}>
                      <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
                        {appt.doctorName}
                      </Text>
                      <Text style={styles.apptClinic} numberOfLines={1}>
                        {appt.specialty ? `${appt.specialty} • ` : ''}
                        {isVideo ? 'Video Consultation' : appt.hospitalName}
                      </Text>
                      <Text style={styles.apptDateTime}>
                        {formatDisplayDate(appt.date)} • {formatTime12h(appt.time)}
                      </Text>
                    </View>
                    {videoStatus.eligible && videoStatus.windowStatus === 'ready' ? (
                      <TouchableOpacity
                        onPress={() =>
                          navigation.navigate('VideoConsultation', {
                            appointmentId: appt.id,
                            role: 'patient',
                          })
                        }
                        style={[styles.apptActionPill, { backgroundColor: COLORS.primary }]}
                      >
                        <Video size={13} color={COLORS.textInverse} />
                        <Text style={[styles.apptActionText, { color: COLORS.textInverse }]}>
                          Join
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.apptActionPill}>
                        <Text style={styles.apptActionText}>Details</Text>
                        <ChevronRight size={14} color={COLORS.primary} />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* D. Health Snapshot */}
        <View style={styles.section}>
          <SectionHeader
            title="Health Snapshot"
            actionLabel="Edit Profile"
            onActionPress={() => navigation.navigate('EditProfile')}
          />
          <View style={[styles.snapshotPanel, depthEnabled && LAYER_STYLES.card]}>
            <View style={styles.snapshotRow}>
              <View
                style={[
                  styles.snapshotIcon,
                  { backgroundColor: COLORS.dangerBg },
                  depthEnabled && LAYER_STYLES.tileDanger,
                ]}
              >
                <Droplet size={17} color={COLORS.danger} />
              </View>
              <View style={styles.snapshotBody}>
                <Text style={styles.snapshotLabel}>Blood Group</Text>
                <Text style={styles.snapshotValue}>
                  {profile?.bloodGroup || 'Not specified'}
                </Text>
              </View>
            </View>

            <View style={styles.hairline} />

            <View style={styles.snapshotRow}>
              <View
                style={[
                  styles.snapshotIcon,
                  { backgroundColor: COLORS.warningBg },
                  depthEnabled && LAYER_STYLES.cardSubtle,
                ]}
              >
                <AlertTriangle size={17} color={COLORS.warningText} />
              </View>
              <View style={styles.snapshotBody}>
                <Text style={styles.snapshotLabel}>Allergies</Text>
                <Text style={styles.snapshotValue}>
                  {profile?.allergies || 'None recorded'}
                </Text>
              </View>
            </View>

            <View style={styles.hairline} />

            <View style={styles.snapshotRow}>
              <View
                style={[
                  styles.snapshotIcon,
                  { backgroundColor: COLORS.primaryLight },
                  depthEnabled && LAYER_STYLES.tileMint,
                ]}
              >
                <HeartPulse size={17} color={COLORS.primary} />
              </View>
              <View style={styles.snapshotBody}>
                <Text style={styles.snapshotLabel}>Existing Conditions</Text>
                <Text style={styles.snapshotValue}>
                  {profile?.conditions || 'None recorded'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {hasDemoRecords ? (
          <View style={styles.demoNotice}>
            <Info size={14} color={COLORS.textMuted} />
            <Text style={styles.demoNoticeText}>
              Demonstration profile and sample records are preloaded for preview.
              Sample values are not verified clinical results.
            </Text>
          </View>
        ) : null}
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
        onEdit={
          selectedAppt && !selectedAppt.doctorId
            ? () => {
                const id = selectedAppt.id;
                setSelectedAppt(null);
                navigation.navigate('Appointments', { editAppointmentId: id });
              }
            : null
        }
        onReschedule={
          selectedAppt?.doctorId
            ? () => {
                const appt = selectedAppt;
                setSelectedAppt(null);
                navigation.navigate('BookAppointment', {
                  doctorId: appt.doctorId,
                  rescheduleAppointmentId: appt.id,
                });
              }
            : null
        }
        onJoinVideo={
          selectedAppt?.consultationType === 'Video'
            ? () => {
                const id = selectedAppt.id;
                setSelectedAppt(null);
                navigation.navigate('VideoConsultation', {
                  appointmentId: id,
                  role: 'patient',
                });
              }
            : null
        }
        onMarkCompleted={() =>
          handleUpdateApptStatus(selectedAppt.id, 'Completed')
        }
        onMarkCancelled={() =>
          handleUpdateApptStatus(selectedAppt.id, 'Cancelled')
        }
        onDelete={() => setDeleteApptId(selectedAppt.id)}
      />

      <ConfirmationDialog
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
    backgroundColor: COLORS.background,
  },
  scrollView: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  section: {
    marginBottom: SPACING.xl,
  },
  overviewStack: {
    position: 'relative',
  },
  overviewStackDepth: {
    marginBottom: 12,
  },
  overviewPlateMint: {
    position: 'absolute',
    left: '8%',
    right: '8%',
    top: 16,
    bottom: -11,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.overviewPlateMint,
  },
  overviewPlateTeal: {
    position: 'absolute',
    left: '4%',
    right: '4%',
    top: 10,
    bottom: -6,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.overviewPlateTeal,
    ...SHADOWS.subtle,
  },
  overviewStrip: {
    position: 'relative',
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.navyPrimary,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  overviewWaveClip: {
    ...StyleSheet.absoluteFill,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressTrackWrap: {
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.navyMuted,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.navyMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: COLORS.tealProgress,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.tealOnDark,
    marginTop: 6,
  },
  timelineWrap: {
    marginTop: 2,
  },
  familyHubBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.md,
    marginTop: SPACING.md,
    gap: SPACING.md,
    ...SHADOWS.subtle,
  },
  familyHubIcon: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  familyHubBody: {
    flex: 1,
    minWidth: 0,
  },
  familyHubSub: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  apptListCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.card,
  },
  apptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  apptRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  apptDoctorAvatar: {
    marginRight: SPACING.md,
  },
  apptInfo: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  apptClinic: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  apptDateTime: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: 4,
  },
  apptActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    gap: 2,
  },
  apptActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  snapshotPanel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    ...SHADOWS.card,
  },
  snapshotRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  snapshotIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  snapshotBody: {
    flex: 1,
  },
  snapshotLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  snapshotValue: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  hairline: {
    height: 1,
    backgroundColor: COLORS.borderLight,
    marginVertical: SPACING.md,
  },
  demoNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: SPACING.sm,
    marginTop: SPACING.xs,
  },
  demoNoticeText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
  },
});
