import { prioritize, WorkspaceVoice } from '../components/medmini/VoiceTools';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Baby,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MessageSquare,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Video,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  MULTI_SYSTEM_DOCTORS_FALLBACK,
  getFallbackDoctorById,
  getSystemMeta,
} from '../features/medicalSystems/medicalSystemsCatalog';
import OpdQueueCard from '../features/opdQueue/OpdQueueCard';
import { opdQueueService } from '../features/opdQueue/opdQueueService';
import { authSessionService } from '../services/authSessionService';
import { appointmentService } from '../services/appointmentService';
import { doctorService } from '../services/doctorService';
import { hospitalService } from '../services/hospitalService';
import { telehealthChatService } from '../features/telehealth/telehealthChatService';
import { newbornScreeningService } from '../features/newbornScreening/newbornScreeningService';
import {
  API_ENDPOINTS,
  backendRequest,
  getAuthToken,
  isRemoteEnabled,
} from '../services/apiClient';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import StatusBadge from '../components/common/StatusBadge';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';

const TABS = [
  { key: 'video', label: 'Video Consults' },
  { key: 'upcoming', label: 'All Upcoming' },
  { key: 'history', label: 'Past / Cancelled' },
  { key: 'availability', label: 'Availability' },
  { key: 'nbsAlerts', label: 'NBS Alerts' },
];

export default function DoctorDashboardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { doctors, profile, authSession, refreshAll } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const [selectedDoctorId, setSelectedDoctorId] = useState(
    authSession?.doctorId || null
  );
  const [doctorAppointments, setDoctorAppointments] = useState([]);
  const [unreadByAppt, setUnreadByAppt] = useState({});
  const [emergencyAlerts, setEmergencyAlerts] = useState([]);
  const [nbsAlerts, setNbsAlerts] = useState([]);
  const [busyNbsId, setBusyNbsId] = useState(null);
  const [activeTab, setActiveTab] = useState('video');
  const [loading, setLoading] = useState(true);
  const [doctorOpdQueue, setDoctorOpdQueue] = useState(null);
  const [advancingQueue, setAdvancingQueue] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [focusId,setFocusId] = useState(null);

  const availableDoctors = React.useMemo(() => {
    const base = Array.isArray(doctors) ? doctors : [];
    const ids = new Set(base.map((d) => d.id));
    const extras = MULTI_SYSTEM_DOCTORS_FALLBACK.filter((d) => !ids.has(d.id)).map((d) =>
      getFallbackDoctorById(d.id)
    );
    return [...base, ...extras];
  }, [doctors]);

  const selectedDoctor =
    availableDoctors.find((d) => d.id === selectedDoctorId) ||
    availableDoctors.find((d) => d.id === authSession?.doctorId) ||
    availableDoctors.find((d) => d.id === 'doc_amara_vance') ||
    availableDoctors[0] ||
    null;

  const authorizeAndLoad = useCallback(async (targetDoc) => {
    if (!targetDoc) {
      setLoading(false);
      return;
    }
    setAuthError(null);
    try {
      await authSessionService.setDoctorSession({
        doctorId: targetDoc.id,
        doctorName: targetDoc.fullName,
      });
      const list = await appointmentService.getDoctorAppointments(targetDoc.id);
      setDoctorAppointments(list);
      telehealthChatService
        .getUnreadSummary({ viewerRole: 'doctor' })
        .then((res) => setUnreadByAppt(res?.byAppointment || {}))
        .catch(() => {});
      newbornScreeningService
        .listDoctorAlerts(targetDoc.id)
        .then((alerts) => setNbsAlerts(alerts))
        .catch(() => setNbsAlerts([]));
      if (isRemoteEnabled() && getAuthToken()) {
        backendRequest(API_ENDPOINTS.DOCTOR_PORTAL_EMERGENCY_NOTIFICATIONS(targetDoc.id))
          .then((res) => setEmergencyAlerts(res?.notifications || []))
          .catch(() => setEmergencyAlerts([]));
      } else {
        setEmergencyAlerts([]);
      }
    } catch (err) {
      setAuthError(err.message || 'Unable to authorize clinician dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!selectedDoctor) return undefined;
    let active = true;
    authSessionService
      .setDoctorSession({
        doctorId: selectedDoctor.id,
        doctorName: selectedDoctor.fullName,
      })
      .then(() => appointmentService.getDoctorAppointments(selectedDoctor.id))
      .then((list) => {
        if (active) {
          setAuthError(null);
          setDoctorAppointments(list);
          setLoading(false);
          telehealthChatService
            .getUnreadSummary({ viewerRole: 'doctor' })
            .then((res) => {
              if (active) setUnreadByAppt(res?.byAppointment || {});
            })
            .catch(() => {});
          newbornScreeningService
            .listDoctorAlerts(selectedDoctor.id)
            .then((alerts) => {
              if (active) setNbsAlerts(alerts);
            })
            .catch(() => {
              if (active) setNbsAlerts([]);
            });
        }
        if (active && isRemoteEnabled() && getAuthToken()) {
          backendRequest(API_ENDPOINTS.DOCTOR_PORTAL_EMERGENCY_NOTIFICATIONS(selectedDoctor.id))
            .then((res) => {
              if (active) setEmergencyAlerts(res?.notifications || []);
            })
            .catch(() => {
              if (active) setEmergencyAlerts([]);
            });
        } else if (active) {
          setEmergencyAlerts([]);
        }
      })
      .catch((err) => {
        if (active) {
          setAuthError(err.message || 'Unable to authorize clinician dashboard.');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [selectedDoctor]);

  const handleExitDoctorPortal = async () => {
    if (isRemoteEnabled()) {
      await authSessionService.logoutFromBackend();
      await refreshAll();
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      return;
    }
    await authSessionService.setPatientSession({
      userId: profile?.id || 'patient_primary',
      displayName: profile?.fullName || 'Eleanor Vance',
    });
    await refreshAll();
    navigation.goBack();
  };

  const handleMarkCompleted = async (apptId) => {
    await appointmentService.updateAppointmentStatus(apptId, 'Completed');
    await refreshAll();
    if (selectedDoctor) await authorizeAndLoad(selectedDoctor);
  };

  const handleConfirmNbsNormal = async (alertItem) => {
    if (!alertItem?.profileId || !alertItem?.record?.testCode) return;
    setBusyNbsId(alertItem.id);
    try {
      await newbornScreeningService.submitResult(alertItem.profileId, {
        testCode: alertItem.record.testCode,
        qualitativeStatus: 'NORMAL',
        resultSummary: 'Confirmatory test normal — cleared by pediatrician.',
      });
      if (selectedDoctor) {
        const refreshed = await newbornScreeningService.listDoctorAlerts(selectedDoctor.id);
        setNbsAlerts(refreshed);
      }
      Alert.alert('Cleared', `${alertItem.babyName}'s screening flag marked confirmed normal.`);
    } catch (err) {
      Alert.alert('Unable to Update', err?.message || 'Could not update newborn alert.');
    } finally {
      setBusyNbsId(null);
    }
  };

  const handleKeepNbsPriority = async (alertItem) => {
    if (!selectedDoctor) return;
    setBusyNbsId(alertItem.id);
    try {
      const refreshed = await newbornScreeningService.listDoctorAlerts(selectedDoctor.id);
      setNbsAlerts(refreshed);
      Alert.alert(
        'Priority Follow-Up Active',
        `${alertItem.babyName} remains on your urgent NBS follow-up queue pending confirmatory testing.`,
      );
    } finally {
      setBusyNbsId(null);
    }
  };

  const handleToggleConsultationMode = async (mode) => {
    if (!selectedDoctor) return;
    const currentModes = selectedDoctor.consultationTypes || ['In-Person'];
    const exists = currentModes.includes(mode);
    const nextModes = exists
      ? currentModes.filter((m) => m !== mode)
      : [...currentModes, mode];
    if (nextModes.length === 0) {
      Alert.alert('Required', 'At least one consultation mode must stay enabled.');
      return;
    }
    await doctorService.updateDoctorAvailability(selectedDoctor.id, {
      consultationTypes: nextModes,
    });
    await refreshAll();
  };

  const handleToggleEmergencyOnCall = async () => {
    if (!selectedDoctor) return;
    const nextVal = !selectedDoctor.emergencyAvailable;
    await doctorService.updateDoctorAvailability(selectedDoctor.id, {
      emergencyAvailable: nextVal,
    });
    if (selectedDoctor.hospitalId) {
      await hospitalService
        .assignOrUpdateDoctor(selectedDoctor.hospitalId, {
          doctorId: selectedDoctor.id,
          emergencyAvailable: nextVal,
        })
        .catch(() => null);
    }
    await refreshAll();
  };

  const filteredAppointments = doctorAppointments.filter((a) => {
    if (activeTab === 'video') {
      return a.consultationType === 'Video' && a.status === 'Upcoming';
    }
    if (activeTab === 'upcoming') {
      return a.status === 'Upcoming';
    }
    if (activeTab === 'history') {
      return a.status !== 'Upcoming';
    }
    return false;
  });

  const nextOpdAppt = doctorAppointments.find(
    (a) => a.status === 'Upcoming' && a.consultationType !== 'Video'
  );

  useEffect(() => {
    let active = true;
    if (!nextOpdAppt) {
      return undefined;
    }
    opdQueueService
      .getQueue(nextOpdAppt)
      .then((q) => {
        if (active) setDoctorOpdQueue(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [nextOpdAppt]);

  const handleCallNextToken = async () => {
    if (!nextOpdAppt) return;
    setAdvancingQueue(true);
    try {
      const updated = await opdQueueService.advanceQueue(nextOpdAppt);
      setDoctorOpdQueue(updated);
    } catch (err) {
      Alert.alert('OPD Queue', err.message || 'Could not advance queue token.');
    } finally {
      setAdvancingQueue(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Doctor Dashboard"
        subtitle="Scheduled consultations & telehealth queue"
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={handleExitDoctorPortal}
            style={styles.patientSwitchBtn}
          >
            <Text style={styles.patientSwitchText}>Patient View</Text>
          </TouchableOpacity>
        }
      />

      <View style={[styles.container, isWide && styles.containerWide]}>
        <WorkspaceVoice enabled={!authError && !loading && !!selectedDoctorId && authSession?.doctorId===selectedDoctorId}
          navigation={navigation} scope="doctor" rows={[...doctorAppointments,...nbsAlerts.map(r=>({...r,workspaceTab:'nbsAlerts'}))]}
          onTab={tab=>{setFocusId(null);setActiveTab(tab);}}
          onPick={row=>{setActiveTab(row.workspaceTab || (row.status==='Upcoming'?'upcoming':'history'));setFocusId(row.id);}}
          hint="Upcoming appointments, availability, patient name"/>
        {/* Clinician Role Selector & Auth Status */}
        <View style={styles.clinicianBar}>
          <View style={styles.authHeader}>
            <ShieldCheck size={15} color={COLORS.primary} />
            <Text style={styles.authLabel}>
              Authorized Clinician Scope (Demo Role Switcher)
            </Text>
          </View>
          {selectedDoctor ? (
            <View style={styles.verifiedPillRow}>
              <Text style={styles.verifiedPillText} numberOfLines={1}>
                {getSystemMeta(selectedDoctor.medicalSystemKey || 'allopathy').shortLabel}
                {' · '}
                {selectedDoctor.degreeQualification || selectedDoctor.qualifications || selectedDoctor.specialization}
                {' · '}
                {String(
                  selectedDoctor.registrationCouncil ||
                    getSystemMeta(selectedDoctor.medicalSystemKey || 'allopathy').councilName
                )
                  .split('—')[0]
                  .trim()}{' '}
                Verified
              </Text>
            </View>
          ) : null}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.docSelectorScroll}
          >
            {availableDoctors.map((doc) => {
              const active = selectedDoctor?.id === doc.id;
              return (
                <TouchableOpacity
                  key={doc.id}
                  onPress={() => setSelectedDoctorId(doc.id)}
                  style={[styles.docChip, active && styles.docChipActive]}
                >
                  <DoctorAvatar
                    doctorId={doc.id}
                    name={doc.fullName}
                    photoUrl={doc.photoUrl}
                    size={22}
                    fallbackColor={doc.avatarTone || COLORS.primaryFill}
                    borderWidth={1}
                  />
                  <Text
                    style={[styles.docChipText, active && styles.docChipTextActive]}
                  >
                    {doc.fullName}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Dashboard Tabs */}
        {nextOpdAppt && doctorOpdQueue ? (
          <View style={{ paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm }}>
            <OpdQueueCard
              queue={doctorOpdQueue}
              doctorMode
              advancing={advancingQueue}
              onAdvance={handleCallNextToken}
            />
          </View>
        ) : null}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tabsScroll}
          contentContainerStyle={styles.tabsRow}
        >
          {TABS.map((t) => {
            const active = activeTab === t.key;
            const label =
              t.key === 'nbsAlerts' && nbsAlerts.length > 0
                ? `${t.label} (${nbsAlerts.length})`
                : t.label;
            return (
              <TouchableOpacity
                key={t.key}
                onPress={() => setActiveTab(t.key)}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        ) : authError ? (
          <View style={styles.center}>
            <EmptyState
              icon={<ShieldCheck size={24} color={COLORS.danger} />}
              title="Authorization Required"
              message={authError}
            />
          </View>
        ) : activeTab === 'nbsAlerts' ? (
          <FlatList
            data={prioritize(nbsAlerts,focusId)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const badgeTone =
                item.status === 'EMERGENCY_RED_FLAG'
                  ? 'danger'
                  : item.status === 'SCREEN_POSITIVE_PRIORITY' ||
                      item.status === 'BORDERLINE_REPEAT'
                    ? 'warning'
                    : 'neutral';
              return (
                <View
                  style={[
                    styles.apptCard,
                    item.status === 'EMERGENCY_RED_FLAG' && styles.nbsCardUrgent,
                  ]}
                >
                  <View style={styles.apptTop}>
                    <View style={styles.patientRow}>
                      {item.status === 'EMERGENCY_RED_FLAG' ? (
                        <AlertTriangle size={16} color={COLORS.danger} />
                      ) : (
                        <Baby size={16} color={COLORS.primary} />
                      )}
                      <Text style={TYPOGRAPHY.h3}>{focusId===item.id?'Medmini · ':''}{item.babyName}</Text>
                    </View>
                    <StatusBadge label={item.status} tone={badgeTone} showDot />
                  </View>

                  <Text style={styles.nbsMetaText}>
                    {item.gestationalWeeks}w • {item.birthWeightGrams} g •{' '}
                    {item.record?.title || item.record?.testCode}
                  </Text>

                  {item.record?.flagReason ? (
                    <Text style={styles.reasonText}>{item.record.flagReason}</Text>
                  ) : null}

                  <Text style={styles.nbsConfirmText}>
                    Confirmatory Test: {item.record?.confirmatoryTest || 'Pediatrician evaluation'}
                  </Text>

                  <View style={styles.cardActions}>
                    <PrimaryButton
                      title="Mark Confirmed Normal"
                      size="sm"
                      loading={busyNbsId === item.id}
                      onPress={() => handleConfirmNbsNormal(item)}
                      style={styles.actionFlex}
                    />
                    <SecondaryButton
                      title="Keep Priority Follow-Up"
                      size="sm"
                      disabled={busyNbsId === item.id}
                      onPress={() => handleKeepNbsPriority(item)}
                      style={styles.actionFlex}
                    />
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon={<Baby size={24} color={COLORS.primary} />}
                title="No flagged newborn alerts"
                message={`No borderline, priority, or emergency NBS flags for ${selectedDoctor?.fullName || 'this clinician'}.`}
              />
            }
          />
        ) : activeTab === 'availability' && selectedDoctor ? (
          <ScrollView contentContainerStyle={styles.listContent}>
            <View style={styles.availCard}>
              <View style={styles.availHeaderRow}>
                <DoctorAvatar
                  doctorId={selectedDoctor.id}
                  name={selectedDoctor.fullName}
                  photoUrl={selectedDoctor.photoUrl}
                  size={44}
                  fallbackColor={selectedDoctor.avatarTone || COLORS.primaryFill}
                />
                <View style={styles.availHeaderMeta}>
                  <Text style={TYPOGRAPHY.h2}>{selectedDoctor.fullName}</Text>
                  <Text style={styles.availSub}>
                    {selectedDoctor.specialization} • {selectedDoctor.hospitalName}
                  </Text>
                </View>
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleInfo}>
                  <Building2 size={18} color={COLORS.primary} />
                  <View>
                    <Text style={TYPOGRAPHY.h3}>In-Person Consultations</Text>
                    <Text style={styles.toggleDesc}>
                      Fee: ${selectedDoctor.inPersonFee}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={selectedDoctor.consultationTypes?.includes('In-Person')}
                  onValueChange={() => handleToggleConsultationMode('In-Person')}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleInfo}>
                  <Video size={18} color={COLORS.secondaryDark} />
                  <View>
                    <Text style={TYPOGRAPHY.h3}>Video Consultations</Text>
                    <Text style={styles.toggleDesc}>
                      Fee: ${selectedDoctor.videoFee ?? selectedDoctor.inPersonFee}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={selectedDoctor.consultationTypes?.includes('Video')}
                  onValueChange={() => handleToggleConsultationMode('Video')}
                  trackColor={{ false: COLORS.border, true: COLORS.primary }}
                />
              </View>

              <View style={styles.toggleRow}>
                <View style={styles.toggleInfo}>
                  <ShieldCheck size={18} color={COLORS.danger} />
                  <View>
                    <Text style={TYPOGRAPHY.h3}>Emergency On-Call Standby</Text>
                    <Text style={styles.toggleDesc}>
                      {selectedDoctor.emergencyAvailable
                        ? 'Listed as on-call for hospital emergency dispatch'
                        : 'Not receiving hospital emergency standby alerts'}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={Boolean(selectedDoctor.emergencyAvailable)}
                  onValueChange={handleToggleEmergencyOnCall}
                  trackColor={{ false: COLORS.border, true: COLORS.danger }}
                />
              </View>

              {selectedDoctor.hospitalName ? (
                <View style={styles.slotsSection}>
                  <Text style={TYPOGRAPHY.label}>Linked Hospital Assignment</Text>
                  <Text style={styles.availSub}>
                    {selectedDoctor.hospitalName}
                    {selectedDoctor.hospitalAddress ? ` • ${selectedDoctor.hospitalAddress}` : ''}
                    {selectedDoctor.hospitalPhone ? ` • ${selectedDoctor.hospitalPhone}` : ''}
                  </Text>
                  {selectedDoctor.hospitalId ? (
                    <SecondaryButton
                      title="Open Linked Hospital"
                      onPress={() =>
                        navigation.navigate('HospitalDetails', {
                          hospitalId: selectedDoctor.hospitalId,
                        })
                      }
                      style={{ marginTop: 6 }}
                    />
                  ) : null}
                </View>
              ) : null}

              <View style={styles.slotsSection}>
                <Text style={TYPOGRAPHY.label}>Configured Daily Time Slots</Text>
                <View style={styles.slotPreviewWrap}>
                  {(selectedDoctor.slotTemplate || []).map((t) => (
                    <View key={t} style={styles.slotBadge}>
                      <Text style={styles.slotBadgeText}>{formatTime12h(t)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            </View>

            <View style={[styles.availCard, { marginTop: SPACING.md }]}>
              <Text style={TYPOGRAPHY.h3}>Emergency Standby Alerts</Text>
              {emergencyAlerts.length > 0 ? (
                emergencyAlerts.map((alert) => (
                  <View key={alert.id} style={styles.toggleRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={TYPOGRAPHY.h3}>
                        {alert.emergencyType || 'Emergency Alert'} ({alert.hospitalName})
                      </Text>
                      <Text style={styles.toggleDesc}>
                        {alert.patientAddress || 'GPS SOS'} • Status: {alert.status}
                      </Text>
                    </View>
                    <StatusBadge status={alert.status} />
                  </View>
                ))
              ) : (
                <Text style={styles.toggleDesc}>
                  {isRemoteEnabled() && getAuthToken()
                    ? 'No active emergency standby notifications at your assigned hospital.'
                    : 'Connect to the Care Team backend with a clinician account to stream live hospital emergency standby alerts.'}
                </Text>
              )}
            </View>
          </ScrollView>
        ) : (
          <FlatList
            data={prioritize(filteredAppointments,focusId)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const isVideo = item.consultationType === 'Video';
              return (
                <View style={styles.apptCard}>
                  {focusId===item.id && <Text>Medmini · Selected</Text>}
                  <View style={styles.apptTop}>
                    <View style={styles.patientRow}>
                      <UserCheck size={16} color={COLORS.primary} />
                      <Text style={TYPOGRAPHY.h3}>
                        {item.patientName || 'Patient'}
                      </Text>
                    </View>
                    <StatusBadge label={item.status} showDot />
                  </View>

                  <View style={styles.metaRow}>
                    <View style={styles.metaPill}>
                      {isVideo ? (
                        <Video size={13} color={COLORS.secondaryDark} />
                      ) : (
                        <Building2 size={13} color={COLORS.primary} />
                      )}
                      <Text style={styles.metaPillText}>
                        {isVideo ? 'Video Consultation' : 'In-Person'}
                      </Text>
                    </View>
                    <Text style={styles.bookingIdText}>
                      #{item.bookingCode || item.id}
                    </Text>
                  </View>

                  <View style={styles.timeRow}>
                    <Calendar size={14} color={COLORS.primary} />
                    <Text style={styles.timeText}>
                      {formatDisplayDate(item.date)}
                    </Text>
                    <Clock size={14} color={COLORS.primary} />
                    <Text style={styles.timeText}>
                      {formatTime12h(item.time)}
                    </Text>
                  </View>

                  {item.reason ? (
                    <Text style={styles.reasonText}>Reason: {item.reason}</Text>
                  ) : null}

                  {item.status === 'Upcoming' ? (
                    <View style={styles.cardActions}>
                      {isVideo ? (
                        <PrimaryButton
                          title="Start Video"
                          size="sm"
                          icon={<Video size={15} color={COLORS.textInverse} />}
                          onPress={() =>
                            navigation.navigate('VideoConsultation', {
                              appointmentId: item.id,
                              role: 'doctor',
                            })
                          }
                          style={styles.actionFlex}
                        />
                      ) : null}
                      <SecondaryButton
                        title={unreadByAppt[item.id] ? `Chat (${unreadByAppt[item.id]})` : 'Chat'}
                        size="sm"
                        icon={<MessageSquare size={15} color={COLORS.primary} />}
                        onPress={() =>
                          navigation.navigate('ConsultationChat', {
                            appointmentId: item.id,
                            role: 'doctor',
                          })
                        }
                        style={styles.actionBtn}
                      />
                      <SecondaryButton
                        title="Complete"
                        size="sm"
                        icon={<CheckCircle2 size={15} color={COLORS.primary} />}
                        onPress={() => handleMarkCompleted(item.id)}
                        style={styles.actionBtn}
                      />
                    </View>
                  ) : null}
                </View>
              );
            }}
            ListEmptyComponent={
              <EmptyState
                icon={<Stethoscope size={24} color={COLORS.primary} />}
                title="No scheduled appointments"
                message={`No ${activeTab === 'video' ? 'upcoming video consultations' : 'appointments'} found for ${selectedDoctor?.fullName || 'this clinician'}.`}
              />
            }
          />
        )}
      </View>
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
  containerWide: {
    maxWidth: 880,
    width: '100%',
    alignSelf: 'center',
  },
  patientSwitchBtn: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  patientSwitchText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  clinicianBar: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  authHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  authLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  verifiedPillRow: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.full,
    paddingHorizontal: 9,
    paddingVertical: 3,
    marginBottom: 8,
  },
  verifiedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.secondaryDark,
  },
  docSelectorScroll: {
    gap: 8,
    paddingBottom: 4,
  },
  docChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  docChipActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  docChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  docChipTextActive: {
    color: COLORS.textInverse,
  },
  tabsScroll: {
    flexGrow: 0,
    marginTop: SPACING.md,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    gap: 4,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 38,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  tabText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  nbsCardUrgent: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
  },
  nbsMetaText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  nbsConfirmText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  tabTextActive: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.md,
  },
  apptCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 8,
    ...SHADOWS.card,
  },
  apptTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  patientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  metaPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  bookingIdText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginRight: 8,
  },
  reasonText: {
    ...TYPOGRAPHY.body,
    fontSize: 13,
  },
  cardActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  actionFlex: {
    flex: 1.4,
  },
  actionBtn: {
    flex: 1,
  },
  availCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  availHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  availHeaderMeta: {
    flex: 1,
  },
  availSub: {
    ...TYPOGRAPHY.body,
    marginTop: 2,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  toggleInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toggleDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  slotsSection: {
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 8,
  },
  slotPreviewWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slotBadge: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  slotBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
}));
