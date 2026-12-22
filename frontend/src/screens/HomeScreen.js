import React, { useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useReducedMotion } from '../hooks/useReducedMotion';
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
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { medicineService } from '../services/medicineService';
import { appointmentService } from '../services/appointmentService';
import { formatDisplayDate, formatTime12h, getGreeting } from '../utils/dateUtils';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import DoseOverview from '../components/dashboard/DoseOverview';
import TimelineItem from '../components/dashboard/TimelineItem';
import QuickActionsRow from '../components/dashboard/QuickActionsRow';
import SectionHeader from '../components/common/SectionHeader';
import EmptyState from '../components/common/EmptyState';
import PermissionBanner from '../components/common/PermissionBanner';
import SnoozeModal from '../components/medicines/SnoozeModal';
import AppointmentDetailModal from '../components/appointments/AppointmentDetailModal';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import ServicesDrawer from '../components/services/ServicesDrawer';
import { useServicesDrawer } from '../hooks/useServicesDrawer';
import { useOptionalMedmini } from '../contexts/MedminiContext';
import { navigateToServiceDestination } from '../navigation/serviceRoutes';

export default function HomeScreen({ navigation }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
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
  const servicesDrawer = useServicesDrawer();
  const medmini = useOptionalMedmini();

  const activeMedicines = medicines.filter((m) => m.status === 'Active');
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 960 && fontScale < 1.4;
  const reducedMotion = useReducedMotion();
  const scroller = React.useRef(null);
  const offsets = React.useRef({ section: 0, row: 0, doses: new Map() });
  const [highlight, setHighlight] = useState(null);
  const review = (key) => {
    const { section, row, doses } = offsets.current;
    if (!doses.has(key)) return;
    setHighlight(key);
    scroller.current?.scrollTo({
      y: Math.max(0, section + (doses.get(key) === 0 ? 0 : row + doses.get(key))),
      animated: !reducedMotion,
    });
  };
  const firstName = profile?.fullName?.trim().split(/\s+/)[0];

  const upcomingAppointments = appointments.filter((a) => a.status === 'Upcoming').slice(0, 2);

  const hasDemoRecords = documents.some((d) => d.isSample) || profile?.id === 'patient_primary';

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
          `Snoozed for ${minutes} minutes. Enable device notifications in Settings to receive an alert banner.`,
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
        onPressMenu={servicesDrawer.open}
        onPressNotifications={() => navigation.navigate('Notifications')}
        onPressProfile={() => navigation.navigate('Profile')}
      />

      <ScrollView
        ref={scroller}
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
        <View style={[styles.columns, wide && styles.wide]}>
          <View style={wide && styles.mainColumn}>
            <View style={styles.welcome}>
              <Text style={styles.greeting}>
                {getGreeting()}
                {firstName ? ', ' + firstName : ''}
              </Text>
              <Text style={TYPOGRAPHY.body}>
                {new Date().toLocaleDateString(undefined, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </Text>
            </View>
            <DoseOverview
              doses={todaySchedule}
              activeCount={activeMedicines.length}
              onReview={review}
              onAdd={() => navigation.navigate('AddMedicine')}
              onHistory={() => navigation.navigate('MedicineHistory')}
            />
            <QuickActionsRow
              onAddMedicine={() => navigation.navigate('AddMedicine')}
              onUploadReport={() => navigation.navigate('HealthRecords', { openUpload: true })}
              onViewAppointments={() => navigation.navigate('Appointments')}
              onEmergencyCard={() => navigation.navigate('EmergencyCard')}
            />

            <View style={styles.notice}>
              {!notificationPermission.granted ? (
                <PermissionBanner onRequestPermission={requestNotificationAccess} />
              ) : null}
            </View>
            {/* B. Medication Schedule (Clinical Timeline) */}
            <View
              style={styles.section}
              onLayout={(e) => {
                offsets.current.section = e.nativeEvent.layout.y;
              }}
            >
              <SectionHeader
                title="Today’s schedule"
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
                <View
                  style={styles.timelineWrap}
                  onLayout={(e) => {
                    offsets.current.row = e.nativeEvent.layout.y;
                  }}
                >
                  {todaySchedule.map((dose, idx) => (
                    <React.Fragment key={dose.doseKey}>
                      <View
                        onLayout={(e) => {
                          offsets.current.doses.set(dose.doseKey, e.nativeEvent.layout.y);
                        }}
                      >
                        <TimelineItem
                          highlighted={highlight === dose.doseKey}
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
                      </View>
                    </React.Fragment>
                  ))}
                </View>
              )}
            </View>
          </View>
          <View style={wide && styles.sideColumn}>
            <View style={styles.section}>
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
            <View style={[styles.section, { flexDirection: 'row', gap: 10 }]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('NearbyHospitals')}
                accessibilityRole="button"
                accessibilityLabel="Find nearby hospitals and beds"
                style={[
                  {
                    flex: 1,
                    backgroundColor: COLORS.surface,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: COLORS.borderLight,
                    padding: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                  depthEnabled && LAYER_STYLES.card,
                ]}
              >
                <View style={{ flex: 1, paddingRight: 6 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.textPrimary }} numberOfLines={1}>
                    Hospitals
                  </Text>
                  <Text style={{ fontSize: 11, color: COLORS.textMuted, marginTop: 2 }} numberOfLines={1}>
                    Beds, ER & map
                  </Text>
                </View>
                <ChevronRight size={15} color={COLORS.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('EmergencySos')}
                accessibilityRole="button"
                accessibilityLabel="Open Emergency SOS and Ambulance Dispatch"
                style={[
                  {
                    flex: 1,
                    backgroundColor: COLORS.dangerBg,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: COLORS.danger,
                    padding: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  },
                  depthEnabled && LAYER_STYLES.card,
                ]}
              >
                <View style={{ flex: 1, paddingRight: 6 }}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.danger }} numberOfLines={1}>
                    Emergency SOS
                  </Text>
                  <Text style={{ fontSize: 11, color: COLORS.danger, marginTop: 2 }} numberOfLines={1}>
                    Ambulance & QR
                  </Text>
                </View>
                <ChevronRight size={15} color={COLORS.danger} />
              </TouchableOpacity>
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
                            style={[styles.apptActionPill, { backgroundColor: COLORS.primaryFill }]}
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
                  Demonstration profile and sample records are preloaded for preview. Sample values
                  are not verified clinical results.
                </Text>
              </View>
            ) : null}
          </View>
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
        onMarkCompleted={() => handleUpdateApptStatus(selectedAppt.id, 'Completed')}
        onMarkCancelled={() => handleUpdateApptStatus(selectedAppt.id, 'Cancelled')}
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
      <ServicesDrawer
        visible={servicesDrawer.visible}
        onClose={servicesDrawer.close}
        onSelectCategory={(item, shortcut) => {
          servicesDrawer.runActionAfterClose(() => {
            if (shortcut) {
              navigateToServiceDestination(navigation, shortcut);
              return;
            }
            navigateToServiceDestination(navigation, {
              targetType: 'stack',
              route: item.route,
            });
          });
        }}
        onOpenMedmini={() => {
          servicesDrawer.runActionAfterClose(() => {
            if (medmini?.openChat) {
              medmini.openChat();
            }
          });
        }}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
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
  columns: { width: '100%', maxWidth: 1160, alignSelf: 'center' },
  wide: { flexDirection: 'row', gap: 26 },
  mainColumn: { flex: 1, minWidth: 0 },
  sideColumn: { width: '34%' },
  welcome: { gap: 4, marginBottom: 18 },
  greeting: { color: COLORS.textPrimary, fontSize: 26, fontWeight: '700', letterSpacing: -0.8 },
  notice: { marginTop: 16 },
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
}));
