import ConsentSummary from '../components/ConsentSummary';
import { prioritize } from '../components/medmini/VoiceTools';
import {StaffTools} from '../features/lifeline/Operations';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ambulance, LocateFixed, Navigation, Radio, ShieldAlert } from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { authSessionService } from '../services/authSessionService';
import {
  AMBULANCE_CATEGORIES,
  AMBULANCE_STATUSES,
  ambulanceService,
} from '../services/ambulanceService';
import { locationService } from '../services/locationService';
import { isRemoteEnabled } from '../services/apiClient';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import HospitalMapCanvas, { openExternalMapDirections } from '../components/hospitals/HospitalMapCanvas';

export default function AmbulanceDashboardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { profile, refreshAll } = useAppData();

  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [focusId,setFocusId] = useState(null);
  const [ambulance, setAmbulance] = useState(null);
  const [assignments, setAssignments] = useState([]);

  const [regForm, setRegForm] = useState({
    vehicleNumber: '',
    driverName: '',
    driverPhone: '',
    category: AMBULANCE_CATEGORIES[0],
    availabilityStatus: 'Available',
  });
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [gpsCoords, setGpsCoords] = useState(null);
  const [sharingLive, setSharingLive] = useState(false);
  const liveSubRef = useRef(null);

  const stopLiveWatch = useCallback(() => {
    if (liveSubRef.current) {
      liveSubRef.current.remove();
      liveSubRef.current = null;
    }
    setSharingLive(false);
  }, []);

  useEffect(() => () => stopLiveWatch(), [stopLiveWatch]);

  const loadAmbulancePortal = useCallback(async () => {
    try {
      const auth = await authSessionService.requireAuthorizedRole('ambulance_staff');
      setSession(auth);
      setAuthError(null);

      const list = await ambulanceService.getAmbulances();
      const target =
        list.find((a) => a.id === auth.ambulanceId) || list[0] || null;
      setAmbulance(target);
      if (target) {
        setRegForm({
          vehicleNumber: target.vehicleNumber || '',
          driverName: target.driverName || '',
          driverPhone: target.driverPhone || '',
          category: target.category || AMBULANCE_CATEGORIES[0],
          availabilityStatus: target.availabilityStatus || 'Available',
        });
        if (target.coordinates) setGpsCoords(target.coordinates);
      }

      if (isRemoteEnabled()) {
        const assignList = await ambulanceService.getAssignments().catch(() => []);
        setAssignments(assignList);
      }
    } catch (err) {
      setAuthError(err.message || 'Ambulance Staff authorization required.');
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => loadAmbulancePortal());
  }, [loadAmbulancePortal]);

  const handleExitPortal = async () => {
    stopLiveWatch();
    if (isRemoteEnabled()) {
      await authSessionService.logoutFromBackend();
      await refreshAll();
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
      return;
    }
    await authSessionService.clearBackendToken();
    await authSessionService.setPatientSession({
      userId: profile?.id || 'patient_primary',
      displayName: profile?.fullName || 'Eleanor Vance',
    });
    await refreshAll();
    navigation.goBack();
  };

  const handleSaveAmbulance = async () => {
    try {
      if (ambulance?.id) {
        await ambulanceService.updateAmbulance(ambulance.id, {
          driverName: regForm.driverName,
          driverPhone: regForm.driverPhone,
          category: regForm.category,
          availabilityStatus: regForm.availabilityStatus,
        });
      } else {
        await ambulanceService.registerAmbulance({
          ...regForm,
          coordinates: gpsCoords,
        });
      }
      await loadAmbulancePortal();
      Alert.alert('Saved', 'Ambulance registration and availability updated.');
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handlePushGpsFix = async () => {
    const gps = await locationService.getCurrentGpsLocation({ askPermission: true });
    if (!gps.ok) {
      Alert.alert('GPS Notice', gps.error);
      return;
    }
    const nextCoords = {
      latitude: gps.location.latitude,
      longitude: gps.location.longitude,
    };
    setGpsCoords(nextCoords);
    if (ambulance?.id) {
      await ambulanceService.pushLocationUpdate(ambulance.id, {
        ...nextCoords,
        speedKmh: gps.location.speed ?? null,
        heading: gps.location.heading ?? null,
      });
      await loadAmbulancePortal();
    }
  };

  const handleToggleLiveBroadcast = async (enabled) => {
    if (!enabled) {
      stopLiveWatch();
      return;
    }
    if (!ambulance?.id) {
      Alert.alert('Register Ambulance', 'Save ambulance profile first before sharing GPS.');
      return;
    }
    try {
      liveSubRef.current = await locationService.startLiveLocationWatch(async (fix) => {
        setGpsCoords({ latitude: fix.latitude, longitude: fix.longitude });
        try {
          await ambulanceService.pushLocationUpdate(ambulance.id, fix);
        } catch {
          // Keep watcher running until user turns off or arrives
        }
      });
      setSharingLive(true);
    } catch (err) {
      Alert.alert('GPS Permission Required', err.message);
    }
  };

  const handleRespond = async (assignId, action) => {
    try {
      if (action === 'reject') {
        await ambulanceService.respondToAssignment(assignId, 'reject', rejectReason || 'Crew busy');
        setRejectId(null);
        setRejectReason('');
      } else {
        await ambulanceService.respondToAssignment(assignId, 'accept');
      }
      await loadAmbulancePortal();
    } catch (err) {
      Alert.alert('Action Error', err.message);
    }
  };

  const handleTripStatus = async (assignId, status) => {
    try {
      await ambulanceService.updateTripStatus(assignId, status);
      if (status === 'En Route' && !sharingLive) {
        await handleToggleLiveBroadcast(true);
      }
      if (status === 'Arrived') {
        stopLiveWatch();
      }
      await loadAmbulancePortal();
    } catch (err) {
      Alert.alert('Trip Update Failed', err.message);
    }
  };

  if (authError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Ambulance Dashboard" onBack={() => navigation.goBack()} />
        <View style={styles.pad}>
          <EmptyState
            icon={<ShieldAlert size={ICON_SIZES.lg} color={COLORS.danger} />}
            title="Ambulance Crew Access Required"
            message={authError}
            actionTitle="Sign In as Ambulance Crew"
            onAction={() =>
              navigation.replace('StaffPortalAuth', { defaultRole: 'AMBULANCE_STAFF' })
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline={session?.authMode === 'REMOTE_BEARER' ? 'Live Dispatch Connected' : 'Local Mode'}
        title={ambulance?.vehicleNumber || 'Ambulance Portal'}
        subtitle="Crew Status, Assignments & GPS Sharing"
        onBack={handleExitPortal}
        rightAction={
          <TouchableOpacity onPress={handleExitPortal} style={styles.exitBtn}>
            <Text style={styles.exitText}>Patient View</Text>
          </TouchableOpacity>
        }
      />

      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        <StaffTools voice={{enabled:!!session && !authError, scope:'ambulance_staff', rows:assignments, hint:'Assignments or patient name', onTab:tab=>{setFocusId(null);}, onPick:row=>{setFocusId(row.id);}}} navigation={navigation} crew />
        <TouchableOpacity accessibilityRole="button" style={styles.exitBtn} onPress={() => navigation.navigate('AmbulanceBooking')}>
          <Text style={styles.exitText}>Scheduled transport</Text>
        </TouchableOpacity>
        {/* GPS Broadcast Card */}
        <Card style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={styles.headRow}>
              <Radio size={18} color={sharingLive ? COLORS.danger : COLORS.primary} />
              <Text style={TYPOGRAPHY.h3}>Authorized GPS Location Sharing</Text>
            </View>
            <Switch
              value={sharingLive}
              onValueChange={handleToggleLiveBroadcast}
              trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.dangerFill }}
              thumbColor={COLORS.surface}
            />
          </View>
          <Text style={TYPOGRAPHY.caption}>
            {gpsCoords
              ? `Current Fix: ${gpsCoords.latitude.toFixed(5)}, ${gpsCoords.longitude.toFixed(5)}`
              : 'No GPS coordinates pushed yet.'}
          </Text>
          <SecondaryButton
            title="Send Single GPS Fix"
            size="sm"
            variant="soft"
            icon={<LocateFixed size={14} color={COLORS.primary} />}
            onPress={handlePushGpsFix}
          />
        </Card>

        {/* Incoming & Active Assignments */}
        <Text style={styles.sectionTitle}>Emergency Assignments</Text>
        {!isRemoteEnabled() ? (
          <Card variant="tinted" style={styles.card}>
            <Text style={TYPOGRAPHY.body}>
              Connect to the backend server (`Staff Portal`) to receive authenticated patient SOS
              assignments and transmit real-time ambulance tracking.
            </Text>
          </Card>
        ) : assignments.length === 0 ? (
          <EmptyState
            icon={<Ambulance size={ICON_SIZES.lg} color={COLORS.primary} />}
            title="No Active Assignments"
            message="When a Hospital Admin assigns your unit to an emergency SOS, pickup and patient consent details appear here."
            actionTitle="Refresh"
            onAction={loadAmbulancePortal}
          />
        ) : (
          prioritize(assignments,focusId).map((asgn) => {
            const sos = asgn.emergencyRequest;
            const med = sos?.consentAuthorizedMedical;
            return (
              <Card key={asgn.id} style={styles.card}>
                  {focusId===asgn.id && <Text>Medmini · Selected</Text>}
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h3}>{sos?.patientName || 'Emergency Pickup'}</Text>
                    <Text style={TYPOGRAPHY.caption}>{sos?.emergencyType}</Text>
                  </View>
                  <StatusBadge label={asgn.status} tone="danger" showDot />
                </View>

                <ConsentSummary request={sos} />
                {med ? (
                  <View style={styles.medBox}>
                    <Text style={styles.medLine}>
                      Blood Group: {med.bloodGroup} • Allergies: {med.allergies}
                    </Text>
                    <Text style={styles.medLine}>Conditions: {med.conditions}</Text>
                    {med.emergencyContact ? (
                      <Text style={styles.medLine}>Contact: {med.emergencyContact}</Text>
                    ) : null}
                  </View>
                ) : null}

                {sos?.assignedHospital ? (
                  <Text style={TYPOGRAPHY.caption}>
                    Destination: {sos.assignedHospital.name} ({sos.assignedHospital.address})
                  </Text>
                ) : null}

                {sos?.coordinates ? (
                  <View style={styles.btnRow}>
                    <SecondaryButton
                      title="Navigate Pickup"
                      size="sm"
                      icon={<Navigation size={14} color={COLORS.primary} />}
                      onPress={() =>
                        openExternalMapDirections(sos.coordinates, sos.patientName || 'Pickup')
                      }
                      style={{ flex: 1 }}
                    />
                    {sos.assignedHospital?.coordinates ? (
                      <SecondaryButton
                        title="Navigate Hospital"
                        size="sm"
                        onPress={() =>
                          openExternalMapDirections(
                            sos.assignedHospital.coordinates,
                            sos.assignedHospital.name
                          )
                        }
                        style={{ flex: 1 }}
                      />
                    ) : null}
                  </View>
                ) : null}

                {sos?.coordinates ? (
                  <HospitalMapCanvas
                    hospitals={sos.assignedHospital ? [sos.assignedHospital] : []}
                    userCoordinates={sos.coordinates}
                    ambulanceCoordinates={gpsCoords}
                    height={160}
                  />
                ) : null}

                {asgn.status === 'Assigned' ? (
                  <View style={styles.btnRow}>
                    <PrimaryButton
                      title="Accept Dispatch"
                      size="sm"
                      onPress={() => handleRespond(asgn.id, 'accept')}
                      style={{ flex: 1 }}
                    />
                    <SecondaryButton
                      title="Reject"
                      variant="outlineDanger"
                      size="sm"
                      onPress={() => setRejectId(asgn.id)}
                      style={{ flex: 1 }}
                    />
                  </View>
                ) : null}

                {asgn.status === 'Accepted' ? (
                  <PrimaryButton
                    title="Start Trip (En Route)"
                    size="sm"
                    onPress={() => handleTripStatus(asgn.id, 'En Route')}
                  />
                ) : null}

                {asgn.status === 'En Route' ? (
                  <PrimaryButton
                    title="Mark Patient Picked Up"
                    size="sm"
                    onPress={() => handleTripStatus(asgn.id, 'Picked Up')}
                  />
                ) : null}

                {asgn.status === 'Picked Up' ? (
                  <PrimaryButton
                    title="Mark Arrived at Hospital"
                    size="sm"
                    onPress={() => handleTripStatus(asgn.id, 'Arrived')}
                  />
                ) : null}
              </Card>
            );
          })
        )}

        {rejectId ? (
          <Card style={styles.card}>
            <Text style={TYPOGRAPHY.h3}>Reject Dispatch Reason</Text>
            <CustomInput
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="e.g. Mechanical maintenance or traffic blockage"
            />
            <View style={styles.btnRow}>
              <PrimaryButton
                title="Confirm Reject"
                danger
                size="sm"
                onPress={() => handleRespond(rejectId, 'reject')}
                style={{ flex: 1 }}
              />
              <SecondaryButton
                title="Cancel"
                size="sm"
                onPress={() => setRejectId(null)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        ) : null}

        {/* Ambulance Registration & Availability */}
        <Text style={styles.sectionTitle}>Ambulance Details & Availability</Text>
        <Card style={styles.card}>
          <CustomInput
            label="Vehicle Registration Number"
            required
            editable={!ambulance?.id}
            value={regForm.vehicleNumber}
            onChangeText={(v) => setRegForm((p) => ({ ...p, vehicleNumber: v }))}
            placeholder="MC-AMB-101"
          />
          <CustomInput
            label="Driver / Crew Name"
            required
            value={regForm.driverName}
            onChangeText={(v) => setRegForm((p) => ({ ...p, driverName: v }))}
          />
          <CustomInput
            label="Contact Number"
            required
            keyboardType="phone-pad"
            value={regForm.driverPhone}
            onChangeText={(v) => setRegForm((p) => ({ ...p, driverPhone: v }))}
          />
          <ChipSelector
            label="Category"
            options={AMBULANCE_CATEGORIES}
            value={regForm.category}
            onChange={(v) => setRegForm((p) => ({ ...p, category: v }))}
          />
          <ChipSelector
            label="Availability Status"
            options={AMBULANCE_STATUSES}
            value={regForm.availabilityStatus}
            onChange={(v) => setRegForm((p) => ({ ...p, availabilityStatus: v }))}
          />
          <PrimaryButton
            title={ambulance?.id ? 'Update Ambulance Status' : 'Register Ambulance'}
            onPress={handleSaveAmbulance}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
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
  pad: {
    flex: 1,
    padding: SPACING.lg,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
  },
  exitBtn: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  exitText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: SPACING.sm,
  },
  card: {
    marginBottom: SPACING.lg,
    gap: SPACING.md,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  medBox: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.pinkBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 3,
  },
  medLine: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.danger,
  },
}));
