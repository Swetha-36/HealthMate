import {Entry} from '../features/lifeline/Blood';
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
  Mic,
  MessageCircle,
  Activity,
  AlertTriangle,
  Calendar,
  ChevronRight,
  Droplet,
  FileText,
  HeartPulse,
  Info,
  Pill,
  Video,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { medicineService } from '../services/medicineService';
import { appointmentService } from '../services/appointmentService';
import { formatDisplayDate, formatTime12h, toLocalDateString } from '../utils/dateUtils';
import { formatVitalValue } from '../utils/vitalsEngine';
import { getRefillStatus } from '../utils/refillUtils';
import { getLocalizedGreeting } from '../constants/i18n';
import { useLanguage } from '../contexts/LanguageContext';
import { useToast } from '../contexts/ToastContext';
import DashboardHeader from '../components/dashboard/DashboardHeader';
import CareModeToggle from '../components/common/CareModeToggle';
import ChildcareHomeContent from '../components/childcare/ChildcareHomeContent';
import DoseOverview from '../components/dashboard/DoseOverview';
import CareModulesGrid from '../components/dashboard/CareModulesGrid';
import TimelineItem from '../components/dashboard/TimelineItem';
import CaringForPill from '../components/dashboard/CaringForPill';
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
import { SpotlightTarget, useSpotlightRegistry } from '../components/medmini/SpotlightRegistry';
import { navigateToServiceDestination } from '../navigation/serviceRoutes';
import PregnancyDashboardCard from '../components/pregnancy/PregnancyDashboardCard';
import ActiveServicesStrip from '../components/dashboard/ActiveServicesStrip';
import QuickServicesRow from '../components/dashboard/QuickServicesRow';
import { opdQueueService } from '../features/opdQueue/opdQueueService';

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
    vitalsSnapshot,
    activePharmacyOrder,
    activeCareBooking,
    activeLabBooking,
    activeRecoveryPlan,
    unreadNotificationsCount,
    notificationPermission,
    refreshAll,
    requestNotificationAccess,
    childcareEnabled,
    childAgeBand,
    setChildcareMode,
    setChildAgeBand,
  } = useAppData();

  const [refreshing, setRefreshing] = useState(false);
  const [snoozeDose, setSnoozeDose] = useState(null);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const [deleteApptId, setDeleteApptId] = useState(null);
  const [refillBannerDismissed, setRefillBannerDismissed] = useState(false);
  const [todayOpdQueue, setTodayOpdQueue] = useState(null);
  const [selectedCareMemberId, setSelectedCareMemberId] = useState('self');
  const depthEnabled = isVisualDepthEnabled();
  const servicesDrawer = useServicesDrawer();
  const medmini = useOptionalMedmini();
  const spotlightRegistry = useSpotlightRegistry();
  const { showToast } = useToast();
  const { language, t } = useLanguage();
  const latestBp = vitalsSnapshot?.latestByMetric?.BP || null;
  const latestGlucose = vitalsSnapshot?.latestByMetric?.GLUCOSE || null;

  const activeMedicines = medicines.filter((m) => m.status === 'Active');
  const lowStockMeds = activeMedicines
    .map((m) => ({ med: m, refill: getRefillStatus(m) }))
    .filter((entry) => entry.refill.level === 'LOW' || entry.refill.level === 'OUT');
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= 960 && fontScale < 1.4;
  const reducedMotion = useReducedMotion();
  const scroller = React.useRef(null);
  const offsets = React.useRef({ section: 0, row: 0, doses: new Map() });
  React.useEffect(() => {
    if (!spotlightRegistry) return undefined;
    spotlightRegistry.registerScrollContainer('Home', scroller.current);
    return () => spotlightRegistry.registerScrollContainer('Home', null);
  }, [spotlightRegistry]);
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
  const todayInPersonAppt = appointments.find(
    (a) =>
      a.status === 'Upcoming' &&
      a.consultationType !== 'Video' &&
      a.date === toLocalDateString(new Date())
  );

  React.useEffect(() => {
    let active = true;
    if (!todayInPersonAppt) {
      return undefined;
    }
    opdQueueService
      .getQueue(todayInPersonAppt)
      .then((q) => {
        if (active) setTodayOpdQueue(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [todayInPersonAppt]);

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
      showToast({
        type: status === 'Taken' ? 'success' : 'info',
        title: status === 'Taken' ? 'Dose marked taken' : 'Dose skipped',
        message: `${dose.medicineName} (${formatTime12h(dose.scheduledTime)}) updated.`,
      });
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
      } else {
        showToast({
          type: 'info',
          title: 'Reminder snoozed',
          message: `${dose.medicineName} will remind you in ${minutes} minutes.`,
        });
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
        careModeToggle={
          <CareModeToggle
            childcareEnabled={childcareEnabled}
            onSelectMode={setChildcareMode}
            onPressFindDoctor={() =>
              navigation.navigate('Appointments', {
                initialSection: 'discover',
                childcareMode: true,
              })
            }
          />
        }
      />

      <ScrollView
        ref={scroller}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onScroll={(e) =>
          spotlightRegistry?.reportScrollOffset('Home', e.nativeEvent.contentOffset.y)
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        <Entry navigation={navigation} />
        {medmini?.authorized && (
          <View style={styles.assistant}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ask Medmini"
              style={styles.assistantChat} onPress={medmini.openChat}>
              <MessageCircle color={COLORS.primary} size={22} />
              <View style={styles.assistantCopy}>
                <Text style={styles.assistantTitle}>Ask Medmini</Text>
                <Text style={styles.assistantHint}>Try “Open my appointments”</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Speak to Medmini"
              style={styles.assistantMic} onPress={() => {
                medmini.openChat();
                medmini.handleMicPress();
              }}>
              <Mic color={COLORS.qrPaper} size={21} />
            </TouchableOpacity>
          </View>
        )}
        {childcareEnabled ? (
          <ChildcareHomeContent
            navigation={navigation}
            childAgeBand={childAgeBand}
            onSelectAgeBand={setChildAgeBand}
            appointments={appointments}
            onSelectAppt={setSelectedAppt}
          />
        ) : (
        <View style={[styles.columns, wide && styles.wide]}>
          <View style={wide && styles.mainColumn}>
            <View style={styles.welcome}>
              <View style={styles.welcomeCopy}>
                <Text style={styles.greeting}>
                  {getLocalizedGreeting(language)}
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
              <SpotlightTarget id="home.caring_for">
                <CaringForPill
                  familyMembers={familySnapshot?.members || []}
                  selectedMemberId={selectedCareMemberId}
                  onSelectMember={setSelectedCareMemberId}
                  onOpenFamilyHub={() => navigation.navigate('FamilyHub')}
                />
              </SpotlightTarget>
            </View>
            <SpotlightTarget id="home.dose_overview">
              <DoseOverview
                doses={todaySchedule}
                activeCount={activeMedicines.length}
                onReview={review}
                onAdd={() => navigation.navigate('AddMedicine')}
                onHistory={() => navigation.navigate('MedicineHistory')}
              />
            </SpotlightTarget>
            <ActiveServicesStrip
              activePharmacyOrder={activePharmacyOrder}
              activeCareBooking={activeCareBooking}
              opdQueue={todayInPersonAppt ? todayOpdQueue : null}
              activeLabBooking={activeLabBooking}
              activeRecoveryPlan={activeRecoveryPlan}
              onOpenPharmacy={() => navigation.navigate('Pharmacy', { initialTab: 'active' })}
              onOpenHomeCare={() => navigation.navigate('HomeHealthcare', { initialTab: 'live' })}
              onOpenOpd={() =>
                navigation.navigate('Appointments', { initialSection: 'myAppointments' })
              }
              onOpenDiagnostics={() => navigation.navigate('Diagnostics', { initialTab: 'track' })}
              onOpenRecovery={() => navigation.navigate('RecoveryAtHome')}
            />
            <PregnancyDashboardCard navigation={navigation} />
            <SpotlightTarget id="home.quick_services">
              <QuickServicesRow
                hasLowStock={lowStockMeds.length > 0}
                onOpenPharmacy={() => navigation.navigate('Pharmacy', { initialTab: 'refills' })}
                onOpenHomeCare={() => navigation.navigate('HomeHealthcare', { initialTab: 'find' })}
                onOpenDiagnostics={() => navigation.navigate('Diagnostics', { initialTab: 'book' })}
                onOpenRecovery={() => navigation.navigate('RecoveryAtHome')}
                onOpenAll={servicesDrawer.open}
              />
            </SpotlightTarget>

            <View style={styles.notice}>
              {!notificationPermission.granted ? (
                <PermissionBanner onRequestPermission={requestNotificationAccess} />
              ) : null}
            </View>
            {/* B. Medication Schedule (Clinical Timeline) */}
            {!refillBannerDismissed && lowStockMeds.length > 0 ? (
              <View style={styles.refillAlertCard}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() =>
                    navigation.navigate('MedicineDetails', {
                      medicineId: lowStockMeds[0].med.id,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Low stock alert for ${lowStockMeds[0].med.name}. Tap to restock.`}
                  style={styles.refillAlertMain}
                >
                  <AlertTriangle size={16} color={lowStockMeds[0].refill.level === 'OUT' ? COLORS.danger : COLORS.warningText} />
                  <Text
                    style={[
                      styles.refillAlertText,
                      lowStockMeds[0].refill.level === 'OUT' && styles.refillAlertTextDanger,
                    ]}
                    numberOfLines={2}
                  >
                    {t('home.lowStock', 'Low stock')}: {lowStockMeds[0].med.name} (
                    {lowStockMeds[0].refill.remaining} left)
                    {lowStockMeds.length > 1 ? ` +${lowStockMeds.length - 1} more` : ''} •{' '}
                    {t('home.tapToRestock', 'Tap to restock')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.84}
                  onPress={() =>
                    navigation.navigate('Pharmacy', {
                      preloadMedicineId: lowStockMeds[0].med.id,
                      initialTab: 'refills',
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Order refill for ${lowStockMeds[0].med.name}`}
                  style={styles.refillOrderBtn}
                >
                  <Text style={styles.refillOrderBtnText}>
                    Order Refill
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRefillBannerDismissed(true)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss low stock alert"
                >
                  <Text style={styles.refillDismiss}>×</Text>
                </TouchableOpacity>
              </View>
            ) : null}
            <View
              style={styles.section}
              onLayout={(e) => {
                offsets.current.section = e.nativeEvent.layout.y;
              }}
            >
              <SectionHeader
                title={t('home.todaySchedule', 'Today’s schedule')}
                actionLabel={t('home.allMedicines', 'All Medicines')}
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
              <SectionHeader title={t('home.careModules', 'Care Modules')} />
              <SpotlightTarget id="home.care_modules">
                <CareModulesGrid
                  navigation={navigation}
                  familyMemberCount={familySnapshot?.summary?.memberCount || 0}
                  familyAlertsCount={familySnapshot?.summary?.alertsCount || 0}
                  latestBp={latestBp}
                  latestGlucose={latestGlucose}
                />
              </SpotlightTarget>
            </View>
            {/* C. Upcoming Appointments */}
            <View style={styles.section}>
              <SectionHeader
                title={t('home.upcomingAppointments', 'Upcoming Appointments')}
                actionLabel={t('home.viewAll', 'View All')}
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
                title={t('home.healthSnapshot', 'Health Snapshot')}
                actionLabel={t('home.editProfile', 'Edit Profile')}
                onActionPress={() => navigation.navigate('EditProfile')}
              />
              <View style={[styles.snapshotPanel, depthEnabled && LAYER_STYLES.card]}>
                <View style={styles.snapshotActionsRow}>
                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={() => navigation.navigate('VisitSummary')}
                    accessibilityRole="button"
                    accessibilityLabel="Open Doctor Visit Brief"
                    style={[styles.snapshotActionChip, depthEnabled && LAYER_STYLES.btnSoftMint]}
                  >
                    <FileText size={14} color={COLORS.primary} />
                    <Text style={styles.snapshotActionChipText}>
                      {t('home.visitBrief', 'Doctor Visit Brief')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.84}
                    onPress={() => navigation.navigate('Vitals')}
                    accessibilityRole="button"
                    accessibilityLabel="View latest vitals and trends"
                    style={styles.vitalQuickPill}
                  >
                    <Activity size={13} color={COLORS.primary} />
                    <Text style={styles.vitalQuickText} numberOfLines={1}>
                      {latestBp || latestGlucose
                        ? [
                            latestBp ? `BP ${formatVitalValue(latestBp)}` : null,
                            latestGlucose ? `Glucose ${formatVitalValue(latestGlucose)} mg/dL` : null,
                          ]
                            .filter(Boolean)
                            .join(' • ')
                        : 'Log Vitals'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.hairline} />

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
        )}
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
        onOpenChat={
          selectedAppt
            ? () => {
                const id = selectedAppt.id;
                setSelectedAppt(null);
                navigation.navigate('ConsultationChat', {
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
        onOpenStaffPortal={() => {
          servicesDrawer.runActionAfterClose(() => {
            navigation.navigate('StaffPortalAuth');
          });
        }}
        onReplayTour={() => {
          servicesDrawer.runActionAfterClose(() => {
            medmini?.startSpotlightTour?.('Home', 0);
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
  welcome: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  assistant: {flexDirection:'row', alignItems:'center', backgroundColor:COLORS.primarySoft,
    borderRadius:18, marginVertical:12, padding:10, gap:8},
  assistantChat: {flex:1, minHeight:48, flexDirection:'row', alignItems:'center', gap:10, paddingLeft:4},
  assistantCopy: {flex:1},
  assistantTitle: {...TYPOGRAPHY.h3, color:COLORS.textPrimary},
  assistantHint: {...TYPOGRAPHY.caption, color:COLORS.textSecondary},
  assistantMic: {height:46,width:46,borderRadius:23,alignItems:'center',justifyContent:'center',backgroundColor:COLORS.primaryFill},
  welcomeCopy: {
    gap: 3,
    flexShrink: 1,
  },
  greeting: { ...TYPOGRAPHY.greeting, color: COLORS.textPrimary, letterSpacing: -0.8 },
  notice: { marginTop: 16 },
  refillAlertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    marginBottom: SPACING.md,
  },
  refillAlertMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  refillAlertText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.warningText,
    fontVariant: ['tabular-nums'],
  },
  refillAlertTextDanger: {
    color: COLORS.danger,
  },
  refillOrderBtn: {
    backgroundColor: COLORS.primaryFill,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  refillOrderBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  refillDismiss: {
    fontSize: 20,
    lineHeight: 20,
    color: COLORS.warningText,
    paddingHorizontal: 4,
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
  snapshotActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  snapshotActionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  snapshotActionChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  vitalQuickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    maxWidth: '100%',
  },
  vitalQuickText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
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
