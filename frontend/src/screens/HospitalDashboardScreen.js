import { prioritize } from '../components/medmini/VoiceTools';
import {StaffTools,HoldBed} from '../features/lifeline/Operations';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import {
  BedDouble,
  Building2,
  CheckCircle2,
  ImagePlus,
  LocateFixed,
  Plus,
  QrCode,
  ShieldAlert,
  Stethoscope,
  Trash2,
  Wrench,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { authSessionService } from '../services/authSessionService';
import {
  BED_CATEGORIES,
  DEFAULT_HOSPITAL_FACILITIES,
  EQUIPMENT_STATUSES,
  hospitalService,
} from '../services/hospitalService';
import { emergencySosService, SOS_STATUS_LABELS } from '../services/emergencySosService';
import { ambulanceService } from '../services/ambulanceService';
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
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import HospitalMapCanvas from '../components/hospitals/HospitalMapCanvas';

const TABS = [
  { key: 'sos', label: 'SOS' },
  { key: 'beds', label: 'Beds' },
  { key: 'equipment', label: 'Equip' },
  { key: 'doctors', label: 'Doctors' },
  { key: 'profile', label: 'Profile' },
];

export default function HospitalDashboardScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { profile, hospitals, refreshAll } = useAppData();

  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState(null);
  const [focusId,setFocusId] = useState(null);
  const [activeTab, setActiveTab] = useState('sos');
  const [hospital, setHospital] = useState(null);

  // SOS & Ambulance state
  const [sosRequests, setSosRequests] = useState([]);
  const [ambulances, setAmbulances] = useState([]);
  const [qrDecoded, setQrDecoded] = useState(null);
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [readinessNotes, setReadinessNotes] = useState('ER Trauma Bay Ready');

  // Bed editing state
  const [bedInputs, setBedInputs] = useState({});

  // Equipment add form state
  const [eqForm, setEqForm] = useState({
    name: '',
    category: 'Life Support',
    totalQuantity: '5',
    availableQuantity: '5',
    status: 'Operational',
  });

  // Doctor connect form state
  const [docForm, setDocForm] = useState({
    fullName: '',
    specialization: 'Emergency Medicine',
    qualifications: 'MD, FACEP',
    consultationTimings: '09:00 AM - 05:00 PM',
    inPersonFee: '100',
    emergencyAvailable: true,
  });

  // Profile form state
  const [profileForm, setProfileForm] = useState(null);
  const [customFacility, setCustomFacility] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const auth = await authSessionService.requireAuthorizedRole('hospital_admin');
      setSession(auth);
      setAuthError(null);

      const targetId = auth.hospitalId || hospitals?.[0]?.id;
      if (targetId) {
        const h = await hospitalService.getHospitalById(targetId);
        setHospital(h);
        if (h) {
          const nextBeds = {};
          BED_CATEGORIES.forEach((cat) => {
            const found = (h.beds || []).find((b) => b.category === cat);
            nextBeds[cat] = {
              totalBeds: String(found?.totalBeds ?? 0),
              occupiedBeds: String(found?.occupiedBeds ?? 0),
            };
          });
          setBedInputs(nextBeds);
          setProfileForm({
            name: h.name || '',
            address: h.address || '',
            city: h.city || '',
            area: h.area || '',
            pinCode: h.pinCode || '',
            latitude: String(h.coordinates?.latitude ?? 39.8),
            longitude: String(h.coordinates?.longitude ?? -89.64),
            phone: h.phone || '',
            email: h.email || '',
            description: h.description || '',
            operatingHours: h.operatingHours || 'Open 24 Hours',
            isOpen: h.isOpen !== false,
            emergencyAvailable: h.emergencyAvailable !== false,
            logoUri: h.logoUri || null,
          });
        }
      }

      if (isRemoteEnabled()) {
        const [reqs, ambs] = await Promise.all([
          emergencySosService.getEmergencyRequests().catch(() => []),
          ambulanceService.getAmbulances().catch(() => []),
        ]);
        setSosRequests(reqs);
        setAmbulances(ambs);
      }
    } catch (err) {
      setAuthError(err.message || 'Hospital Admin authorization required.');
    }
  }, [hospitals]);

  useEffect(() => {
    Promise.resolve().then(() => loadDashboard());
  }, [loadDashboard]);

  const handleExitPortal = async () => {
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

  const handleSaveBeds = async () => {
    if (!hospital) return;
    setSaving(true);
    try {
      const payload = BED_CATEGORIES.map((cat) => ({
        category: cat,
        totalBeds: Number(bedInputs[cat]?.totalBeds || 0),
        occupiedBeds: Number(bedInputs[cat]?.occupiedBeds || 0),
      }));
      const updated = await hospitalService.updateBeds(hospital.id, payload);
      setHospital(updated);
      await refreshAll();
      Alert.alert('Beds Updated', 'Hospital bed capacity and availability saved.');
    } catch (err) {
      Alert.alert('Validation Error', err.message || 'Check bed counts.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFacility = async (code, label) => {
    if (!hospital) return;
    const base = hospital.facilities?.length ? [...hospital.facilities] : [];
    const idx = base.findIndex((f) => f.code === code);
    if (idx >= 0) {
      base[idx] = { ...base[idx], available: !base[idx].available };
    } else {
      base.push({ code, label, available: true, details: '' });
    }
    const updated = await hospitalService.updateFacilities(hospital.id, base);
    setHospital(updated);
    await refreshAll();
  };

  const handleAddCustomFacility = async () => {
    if (!hospital || !customFacility.trim()) return;
    const label = customFacility.trim();
    const code = label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const base = [...(hospital.facilities || []), { code, label, available: true, details: '' }];
    const updated = await hospitalService.updateFacilities(hospital.id, base);
    setHospital(updated);
    setCustomFacility('');
    await refreshAll();
  };

  const handleAddEquipment = async () => {
    if (!hospital) return;
    try {
      const updated = await hospitalService.upsertEquipment(hospital.id, {
        name: eqForm.name,
        category: eqForm.category,
        totalQuantity: Number(eqForm.totalQuantity),
        availableQuantity: Number(eqForm.availableQuantity),
        status: eqForm.status,
      });
      setHospital(updated);
      setEqForm({
        name: '',
        category: 'Life Support',
        totalQuantity: '5',
        availableQuantity: '5',
        status: 'Operational',
      });
      await refreshAll();
    } catch (err) {
      Alert.alert('Equipment Error', err.message);
    }
  };

  const handleCycleEquipmentStatus = async (eq) => {
    if (!hospital) return;
    const nextIdx = (EQUIPMENT_STATUSES.indexOf(eq.status) + 1) % EQUIPMENT_STATUSES.length;
    const nextStatus = EQUIPMENT_STATUSES[nextIdx];
    const updated = await hospitalService.upsertEquipment(hospital.id, {
      ...eq,
      status: nextStatus,
    });
    setHospital(updated);
    await refreshAll();
  };

  const handleToggleDoctorEmergency = async (doc) => {
    if (!hospital) return;
    const updated = await hospitalService.assignOrUpdateDoctor(hospital.id, {
      doctorId: doc.id,
      emergencyAvailable: !doc.emergencyAvailable,
      emergencyOnCall: !doc.emergencyAvailable,
    });
    setHospital(updated);
    await refreshAll();
  };

  const handleAddDoctor = async () => {
    if (!hospital) return;
    try {
      const updated = await hospitalService.assignOrUpdateDoctor(hospital.id, {
        fullName: docForm.fullName,
        specialization: docForm.specialization,
        qualifications: docForm.qualifications,
        consultationTimings: docForm.consultationTimings,
        inPersonFee: Number(docForm.inPersonFee || 90),
        emergencyAvailable: docForm.emergencyAvailable,
        emergencyOnCall: docForm.emergencyAvailable,
      });
      setHospital(updated);
      setDocForm({
        fullName: '',
        specialization: 'Emergency Medicine',
        qualifications: 'MD, FACEP',
        consultationTimings: '09:00 AM - 05:00 PM',
        inPersonFee: '100',
        emergencyAvailable: true,
      });
      await refreshAll();
      Alert.alert('Doctor Connected', 'Doctor profile added and linked to this hospital.');
    } catch (err) {
      Alert.alert('Doctor Error', err.message);
    }
  };

  const handlePickImage = async (target) => {
    if (!hospital) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Needed', 'Allow photo library access to upload hospital images.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    const uri = res.assets[0].uri;
    if (target === 'logo') {
      setProfileForm((p) => ({ ...p, logoUri: uri }));
    } else {
      const updated = await hospitalService.addHospitalPhoto(hospital.id, {
        uri,
        caption: 'Facility Photo',
      });
      setHospital(updated);
    }
  };

  const handleSaveProfile = async () => {
    if (!hospital || !profileForm) return;
    setSaving(true);
    try {
      const updated = await hospitalService.saveHospitalProfile(hospital.id, profileForm);
      setHospital(updated);
      await refreshAll();
      Alert.alert('Hospital Saved', 'Hospital profile details updated.');
    } catch (err) {
      Alert.alert('Save Error', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDetectHospitalGps = async () => {
    const gps = await locationService.getCurrentGpsLocation({ askPermission: true });
    if (gps.ok) {
      setProfileForm((p) => ({
        ...p,
        latitude: String(gps.location.latitude),
        longitude: String(gps.location.longitude),
      }));
    } else {
      Alert.alert('GPS Notice', gps.error);
    }
  };

  // --- SOS Actions ---
  const handleAcceptSos = async (reqId, ambulanceId = null) => {
    try {
      await emergencySosService.acceptEmergencyRequest(reqId, {
        ambulanceId,
        readinessNotes,
      });
      await loadDashboard();
    } catch (err) {
      Alert.alert('Action Failed', err.message);
    }
  };

  const handleRejectSos = async () => {
    if (!rejectId) return;
    try {
      await emergencySosService.rejectEmergencyRequest(rejectId, rejectReason);
      setRejectId(null);
      setRejectReason('');
      await loadDashboard();
    } catch (err) {
      Alert.alert('Reject Error', err.message);
    }
  };

  const handleConfirmArrival = async (reqId) => {
    try {
      await emergencySosService.updateReadinessOrArrival(reqId, {
        readinessNotes,
        confirmArrival: true,
      });
      await loadDashboard();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleOpenQr = async (req) => {
    try {
      const summary = await emergencySosService.openConsentQrSummary(
        req.id,
        req.emergencyQrToken
      );
      setQrDecoded(summary);
    } catch (err) {
      Alert.alert('QR Access Denied', err.message);
    }
  };

  if (authError) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Hospital Dashboard" onBack={() => navigation.goBack()} />
        <View style={styles.pad}>
          <EmptyState
            icon={<ShieldAlert size={ICON_SIZES.lg} color={COLORS.danger} />}
            title="Hospital Admin Access Required"
            message={authError}
            actionTitle="Sign In as Hospital Admin"
            onAction={() =>
              navigation.replace('StaffPortalAuth', { defaultRole: 'HOSPITAL_ADMIN' })
            }
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline={session?.authMode === 'REMOTE_BEARER' ? 'Backend Connected' : 'Local Admin Mode'}
        title={hospital?.name || 'Hospital Dashboard'}
        subtitle="Beds, Facilities, Equipment, Doctors & SOS"
        onBack={handleExitPortal}
        rightAction={
          <TouchableOpacity onPress={handleExitPortal} style={styles.exitBtn}>
            <Text style={styles.exitText}>Patient View</Text>
          </TouchableOpacity>
        }
      />

      <StaffTools voice={{enabled:!!session && !authError, scope:'hospital_admin', rows:[
        ...sosRequests.map(r=>({...r,workspaceTab:'sos'})),
        ...(hospital?.equipment||[]).map(r=>({...r,workspaceTab:'equipment'})),
        ...(hospital?.doctors||[]).map(r=>({...r,workspaceTab:'doctors'})),
      ], hint:'Beds, equipment, doctor, SOS or patient name', onTab:tab=>{setFocusId(null);setActiveTab(tab);}, onPick:row=>{setActiveTab(row.workspaceTab);setFocusId(row.id);}}} navigation={navigation} />
      {/* Section Tabs */}
      <View style={styles.tabStrip}>
        {TABS.map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setActiveTab(t.key)}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent}>
        {/* TAB 1: SOS EMERGENCY REQUESTS */}
        {activeTab === 'sos' ? (
          <>
            {!isRemoteEnabled() ? (
              <Card variant="tinted" style={styles.card}>
                <Text style={TYPOGRAPHY.h3}>Connect Backend for Live SOS Dispatch</Text>
                <Text style={TYPOGRAPHY.body}>
                  Start the backend API (`npm run backend`) and sign in via Staff Portal to receive
                  live emergency SOS notifications and ambulance telemetry.
                </Text>
                <SecondaryButton
                  title="Connect Staff Backend"
                  size="sm"
                  onPress={() =>
                    navigation.navigate('StaffPortalAuth', { defaultRole: 'HOSPITAL_ADMIN' })
                  }
                />
              </Card>
            ) : sosRequests.length === 0 ? (
              <EmptyState
                icon={<ShieldAlert size={ICON_SIZES.lg} color={COLORS.primary} />}
                title="No Incoming SOS Requests"
                message="Emergency SOS dispatches routed to your hospital appear here with patient consent QR access."
                actionTitle="Refresh Queue"
                onAction={loadDashboard}
              />
            ) : (
              prioritize(sosRequests,focusId).map((req) => (
                <Card key={req.id} style={styles.card}>
                  {focusId===req.id && <Text>Medmini · Selected</Text>}
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={TYPOGRAPHY.h3}>{req.patientName}</Text>
                      <Text style={TYPOGRAPHY.caption}>{req.emergencyType}</Text>
                    </View>
                    <StatusBadge
                      label={SOS_STATUS_LABELS[req.status] || req.status}
                      tone="danger"
                      showDot
                    />
                  </View>

                  <Text style={TYPOGRAPHY.caption}>
                    GPS: {req.coordinates?.latitude?.toFixed(4)}, {req.coordinates?.longitude?.toFixed(4)} •{' '}
                    Available Beds: {hospital?.bedSummary?.availableBeds ?? 0} • Emergency Docs:{' '}
                    {hospital?.emergencyDoctorsCount ?? 0}
                  </Text>

                  {req.emergencyType?.endsWith(' requested') && <HoldBed id={req.id} />}
                  <SecondaryButton
                    title="View Consent QR Medical Summary"
                    size="sm"
                    variant="soft"
                    icon={<QrCode size={15} color={COLORS.primary} />}
                    onPress={() => handleOpenQr(req)}
                  />

                  <CustomInput
                    label="ER Readiness Notes"
                    value={readinessNotes}
                    onChangeText={setReadinessNotes}
                    style={{ marginBottom: SPACING.sm }}
                  />

                  {req.status === 'HOSPITAL_NOTIFIED' && req.emergencyType?.endsWith(' requested') ? (
<View>{ambulances.filter(a=>a.availabilityStatus==='Available').map(a=><SecondaryButton key={a.id} title={'Assign '+a.vehicleNumber+' • '+a.category} onPress={()=>handleAcceptSos(req.id,a.id)}/>)}<SecondaryButton title="Decline and escalate" onPress={()=>setRejectId(req.id)}/></View>
) : req.status === 'HOSPITAL_NOTIFIED' ? (
                    <>
                      <View style={styles.btnRow}>
                        <PrimaryButton
                          title="Accept SOS"
                          size="sm"
                          onPress={() => handleAcceptSos(req.id, ambulances[0]?.id || null)}
                          style={{ flex: 1 }}
                        />
                        <SecondaryButton
                          title="Decline"
                          variant="outlineDanger"
                          size="sm"
                          onPress={() => setRejectId(req.id)}
                          style={{ flex: 1 }}
                        />
                      </View>
                      {ambulances.filter((a) => a.availabilityStatus === 'Available').length > 0 ? (
                        <Text style={TYPOGRAPHY.caption}>
                          Accepting auto-assigns available ambulance{' '}
                          {ambulances.find((a) => a.availabilityStatus === 'Available')?.vehicleNumber}.
                        </Text>
                      ) : null}
                    </>
                  ) : null}

                  {['HOSPITAL_ACCEPTED', 'AMBULANCE_ASSIGNED', 'AMBULANCE_EN_ROUTE'].includes(
                    req.status
                  ) ? (
                    <PrimaryButton
                      title="Confirm Patient Arrival"
                      size="sm"
                      icon={<CheckCircle2 size={15} color={COLORS.textInverse} />}
                      onPress={() => handleConfirmArrival(req.id)}
                    />
                  ) : null}

                  {req.assignedAmbulance ? (
                    <HospitalMapCanvas
                      hospitals={hospital ? [hospital] : []}
                      userCoordinates={req.coordinates}
                      ambulanceCoordinates={
                        req.assignedAmbulance.currentLatitude !== null
                          ? {
                              latitude: req.assignedAmbulance.currentLatitude,
                              longitude: req.assignedAmbulance.currentLongitude,
                            }
                          : null
                      }
                      selectedHospitalId={hospital?.id}
                      height={160}
                    />
                  ) : null}
                </Card>
              ))
            )}

            {rejectId ? (
              <Card style={styles.card}>
                <Text style={TYPOGRAPHY.h3}>Reason for Declining Request</Text>
                <CustomInput
                  value={rejectReason}
                  onChangeText={setRejectReason}
                  placeholder="e.g. All ICU trauma beds currently occupied"
                />
                <View style={styles.btnRow}>
                  <PrimaryButton
                    title="Submit Rejection"
                    danger
                    size="sm"
                    onPress={handleRejectSos}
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

            {qrDecoded ? (
              <Card variant="tinted" style={styles.card}>
                <Text style={TYPOGRAPHY.h3}>Consent-Scoped Emergency QR Data</Text>
                <Text style={TYPOGRAPHY.body}>
                  Patient: {qrDecoded.patientName} • Blood Group: {qrDecoded.bloodGroup}
                </Text>
                <Text style={TYPOGRAPHY.body}>Allergies: {qrDecoded.allergies}</Text>
                <Text style={TYPOGRAPHY.body}>Conditions: {qrDecoded.conditions}</Text>
                <Text style={TYPOGRAPHY.body}>
                  Emergency Contact: {qrDecoded.emergencyContact || 'Not disclosed'}
                </Text>
                <SecondaryButton title="Close QR Summary" size="sm" onPress={() => setQrDecoded(null)} />
              </Card>
            ) : null}
          </>
        ) : null}

        {/* TAB 2: BEDS & FACILITIES */}
        {activeTab === 'beds' && hospital ? (
          <>
            <Card style={styles.card}>
              <View style={styles.sectionHeadRow}>
                <BedDouble size={18} color={COLORS.primary} />
                <Text style={TYPOGRAPHY.h2}>Bed Capacity & Availability</Text>
              </View>
              <Text style={TYPOGRAPHY.caption}>
                Available beds are auto-calculated (`Total - Occupied`) and validated against
                negative or overflowing counts.
              </Text>

              {BED_CATEGORIES.map((cat) => {
                const totalNum = Math.max(0, Number(bedInputs[cat]?.totalBeds || 0));
                const occNum = Math.max(0, Number(bedInputs[cat]?.occupiedBeds || 0));
                const calcAvail = totalNum - occNum;
                return (
                  <View key={cat} style={styles.bedEditorBox}>
                    <View style={styles.rowBetween}>
                      <Text style={TYPOGRAPHY.h3}>{cat} Beds</Text>
                      <StatusBadge
                        label={calcAvail >= 0 ? `${calcAvail} Available` : 'Invalid'}
                        tone={calcAvail > 0 ? 'success' : 'danger'}
                      />
                    </View>
                    <View style={styles.rowTwo}>
                      <CustomInput
                        label="Total"
                        keyboardType="numeric"
                        value={bedInputs[cat]?.totalBeds ?? '0'}
                        onChangeText={(v) =>
                          setBedInputs((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], totalBeds: v },
                          }))
                        }
                        style={{ flex: 1, marginBottom: 0 }}
                      />
                      <CustomInput
                        label="Occupied"
                        keyboardType="numeric"
                        value={bedInputs[cat]?.occupiedBeds ?? '0'}
                        onChangeText={(v) =>
                          setBedInputs((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], occupiedBeds: v },
                          }))
                        }
                        style={{ flex: 1, marginBottom: 0 }}
                      />
                    </View>
                  </View>
                );
              })}

              <PrimaryButton title="Save Bed Counts" loading={saving} onPress={handleSaveBeds} />
            </Card>

            <Card style={styles.card}>
              <Text style={TYPOGRAPHY.h2}>Hospital Facilities</Text>
              {DEFAULT_HOSPITAL_FACILITIES.map((def) => {
                const current = (hospital.facilities || []).find((f) => f.code === def.code);
                const enabled = Boolean(current?.available);
                return (
                  <View key={def.code} style={styles.switchRow}>
                    <Text style={TYPOGRAPHY.bodyMedium}>{def.label}</Text>
                    <Switch
                      value={enabled}
                      onValueChange={() => handleToggleFacility(def.code, def.label)}
                      trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                      thumbColor={COLORS.primary}
                    />
                  </View>
                );
              })}

              <View style={styles.rowTwo}>
                <CustomInput
                  value={customFacility}
                  onChangeText={setCustomFacility}
                  placeholder="Add other facility (e.g. Dialysis)"
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <PrimaryButton title="Add" size="sm" onPress={handleAddCustomFacility} />
              </View>
            </Card>
          </>
        ) : null}

        {/* TAB 3: EQUIPMENT */}
        {activeTab === 'equipment' && hospital ? (
          <>
            <Card style={styles.card}>
              <View style={styles.sectionHeadRow}>
                <Wrench size={18} color={COLORS.primary} />
                <Text style={TYPOGRAPHY.h2}>Add Medical Equipment</Text>
              </View>
              <CustomInput
                label="Equipment Name"
                value={eqForm.name}
                onChangeText={(v) => setEqForm((p) => ({ ...p, name: v }))}
                placeholder="e.g. Portable Ventilator"
              />
              <CustomInput
                label="Category"
                value={eqForm.category}
                onChangeText={(v) => setEqForm((p) => ({ ...p, category: v }))}
                placeholder="Life Support, Radiology, Surgical"
              />
              <View style={styles.rowTwo}>
                <CustomInput
                  label="Total Qty"
                  keyboardType="numeric"
                  value={eqForm.totalQuantity}
                  onChangeText={(v) => setEqForm((p) => ({ ...p, totalQuantity: v }))}
                  style={{ flex: 1 }}
                />
                <CustomInput
                  label="Available Qty"
                  keyboardType="numeric"
                  value={eqForm.availableQuantity}
                  onChangeText={(v) => setEqForm((p) => ({ ...p, availableQuantity: v }))}
                  style={{ flex: 1 }}
                />
              </View>
              <ChipSelector
                label="Status"
                options={EQUIPMENT_STATUSES}
                value={eqForm.status}
                onChange={(v) => setEqForm((p) => ({ ...p, status: v }))}
              />
              <PrimaryButton title="Add Equipment" onPress={handleAddEquipment} />
            </Card>

            {prioritize(hospital.equipment || [],focusId).map((eq) => (
              <Card key={eq.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h3}>{focusId===eq.id?'Medmini · ':''}{eq.name}</Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {eq.category} • {eq.availableQuantity}/{eq.totalQuantity} available
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleCycleEquipmentStatus(eq)}>
                    <StatusBadge
                      label={eq.status}
                      tone={eq.status === 'Operational' ? 'success' : 'warning'}
                    />
                  </TouchableOpacity>
                </View>
              </Card>
            ))}
          </>
        ) : null}

        {/* TAB 4: DOCTORS */}
        {activeTab === 'doctors' && hospital ? (
          <>
            <Card style={styles.card}>
              <View style={styles.sectionHeadRow}>
                <Stethoscope size={18} color={COLORS.primary} />
                <Text style={TYPOGRAPHY.h2}>
                  Hospital Doctors ({hospital.totalDoctors || 0} Total)
                </Text>
              </View>
              <Text style={TYPOGRAPHY.caption}>
                Connected to HealthMate&apos;s unified doctor catalog & booking schedules.
              </Text>

              {prioritize(hospital.doctors || [],focusId).map((doc) => (
                <View key={doc.id} style={styles.docRowCard}>
                  <DoctorAvatar doctorId={doc.id} name={doc.fullName} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h3}>{focusId===doc.id?'Medmini · ':''}{doc.fullName}</Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {doc.specialization} • {doc.consultationTimings || '09:00 AM - 05:00 PM'}
                    </Text>
                  </View>
                  <View style={styles.emgToggleCol}>
                    <Text style={styles.emgLabel}>Emergency</Text>
                    <Switch
                      value={Boolean(doc.emergencyAvailable)}
                      onValueChange={() => handleToggleDoctorEmergency(doc)}
                      trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.dangerFill }}
                      thumbColor={COLORS.surface}
                    />
                  </View>
                </View>
              ))}
            </Card>

            <Card style={styles.card}>
              <Text style={TYPOGRAPHY.h2}>Assign New Doctor to Hospital</Text>
              <CustomInput
                label="Doctor Full Name"
                value={docForm.fullName}
                onChangeText={(v) => setDocForm((p) => ({ ...p, fullName: v }))}
                placeholder="Dr. Anita Rao"
              />
              <CustomInput
                label="Specialization"
                value={docForm.specialization}
                onChangeText={(v) => setDocForm((p) => ({ ...p, specialization: v }))}
              />
              <CustomInput
                label="Consultation Timings"
                value={docForm.consultationTimings}
                onChangeText={(v) => setDocForm((p) => ({ ...p, consultationTimings: v }))}
              />
              <CustomInput
                label="In-Person Fee (USD)"
                keyboardType="numeric"
                value={docForm.inPersonFee}
                onChangeText={(v) => setDocForm((p) => ({ ...p, inPersonFee: v }))}
              />
              <View style={styles.switchRow}>
                <Text style={TYPOGRAPHY.bodyMedium}>Available for Emergencies</Text>
                <Switch
                  value={docForm.emergencyAvailable}
                  onValueChange={(v) => setDocForm((p) => ({ ...p, emergencyAvailable: v }))}
                  trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                  thumbColor={COLORS.primary}
                />
              </View>
              <PrimaryButton
                title="Connect Doctor"
                icon={<Plus size={16} color={COLORS.textInverse} />}
                onPress={handleAddDoctor}
              />
            </Card>
          </>
        ) : null}

        {/* TAB 5: HOSPITAL PROFILE & PHOTOS */}
        {activeTab === 'profile' && profileForm ? (
          <Card style={styles.card}>
            <View style={styles.sectionHeadRow}>
              <Building2 size={18} color={COLORS.primary} />
              <Text style={TYPOGRAPHY.h2}>Hospital Profile & Photos</Text>
            </View>

            <View style={styles.btnRow}>
              <SecondaryButton
                title="Upload Logo"
                size="sm"
                icon={<ImagePlus size={14} color={COLORS.primary} />}
                onPress={() => handlePickImage('logo')}
                style={{ flex: 1 }}
              />
              <SecondaryButton
                title="Add Photo"
                size="sm"
                icon={<ImagePlus size={14} color={COLORS.primary} />}
                onPress={() => handlePickImage('gallery')}
                style={{ flex: 1 }}
              />
            </View>

            {hospital?.photos?.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {hospital.photos.map((ph) => (
                  <View key={ph.id} style={styles.photoMiniWrap}>
                    <Image source={{ uri: ph.uri }} style={styles.photoMini} />
                    <TouchableOpacity
                      onPress={() => hospitalService.removeHospitalPhoto(hospital.id, ph.id).then(setHospital)}
                      style={styles.removePhoto}
                    >
                      <Trash2 size={12} color={COLORS.danger} />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            ) : null}

            <CustomInput
              label="Hospital Name"
              required
              value={profileForm.name}
              onChangeText={(v) => setProfileForm((p) => ({ ...p, name: v }))}
            />
            <CustomInput
              label="Complete Address"
              required
              value={profileForm.address}
              onChangeText={(v) => setProfileForm((p) => ({ ...p, address: v }))}
            />
            <View style={styles.rowTwo}>
              <CustomInput
                label="City"
                required
                value={profileForm.city}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, city: v }))}
                style={{ flex: 1 }}
              />
              <CustomInput
                label="PIN Code"
                value={profileForm.pinCode}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, pinCode: v }))}
                style={{ flex: 1 }}
              />
            </View>
            <View style={styles.rowTwo}>
              <CustomInput
                label="Latitude"
                keyboardType="numeric"
                value={profileForm.latitude}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, latitude: v }))}
                style={{ flex: 1 }}
              />
              <CustomInput
                label="Longitude"
                keyboardType="numeric"
                value={profileForm.longitude}
                onChangeText={(v) => setProfileForm((p) => ({ ...p, longitude: v }))}
                style={{ flex: 1 }}
              />
            </View>
            <SecondaryButton
              title="Use Device GPS Coordinates"
              size="sm"
              variant="soft"
              icon={<LocateFixed size={14} color={COLORS.primary} />}
              onPress={handleDetectHospitalGps}
            />
            <CustomInput
              label="Contact Number"
              required
              value={profileForm.phone}
              onChangeText={(v) => setProfileForm((p) => ({ ...p, phone: v }))}
            />
            <CustomInput
              label="Email"
              value={profileForm.email}
              onChangeText={(v) => setProfileForm((p) => ({ ...p, email: v }))}
            />
            <CustomInput
              label="Operating Hours"
              value={profileForm.operatingHours}
              onChangeText={(v) => setProfileForm((p) => ({ ...p, operatingHours: v }))}
            />
            <CustomInput
              label="Description"
              multiline
              value={profileForm.description}
              onChangeText={(v) => setProfileForm((p) => ({ ...p, description: v }))}
            />

            <View style={styles.switchRow}>
              <Text style={TYPOGRAPHY.bodyMedium}>Hospital Currently Open</Text>
              <Switch
                value={profileForm.isOpen}
                onValueChange={(v) => setProfileForm((p) => ({ ...p, isOpen: v }))}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                thumbColor={COLORS.primary}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={TYPOGRAPHY.bodyMedium}>Emergency Department Available</Text>
              <Switch
                value={profileForm.emergencyAvailable}
                onValueChange={(v) => setProfileForm((p) => ({ ...p, emergencyAvailable: v }))}
                trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.dangerFill }}
                thumbColor={COLORS.surface}
              />
            </View>

            <PrimaryButton title="Save Hospital Profile" loading={saving} onPress={handleSaveProfile} />
          </Card>
        ) : null}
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
  tabStrip: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    gap: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  tabPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
  },
  tabPillActive: {
    backgroundColor: COLORS.navyPrimary,
  },
  tabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.textInverse,
  },
  card: {
    marginBottom: SPACING.lg,
    gap: SPACING.md,
  },
  sectionHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTwo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  bedEditorBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  docRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  emgToggleCol: {
    alignItems: 'center',
  },
  emgLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  photoMiniWrap: {
    position: 'relative',
  },
  photoMini: {
    width: 84,
    height: 64,
    borderRadius: RADIUS.sm,
  },
  removePhoto: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: COLORS.surface,
    padding: 4,
    borderRadius: 10,
  },
}));
