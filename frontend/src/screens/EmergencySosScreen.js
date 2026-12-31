import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import QRCode from 'react-native-qrcode-svg';
import {
  Ambulance,
  LocateFixed,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  EMERGENCY_TYPES,
  emergencySosService,
  SOS_STATUS_LABELS,
} from '../services/emergencySosService';
import { locationService } from '../services/locationService';
import { checkBackendHealth } from '../services/apiClient';
import { formatTimestamp } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import SosTimeline from '../components/emergency/SosTimeline';
import HospitalMapCanvas from '../components/hospitals/HospitalMapCanvas';

export default function EmergencySosScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { profile, emergencySettings, refreshAll } = useAppData();
  const preferredHospitalId = route?.params?.preferredHospitalId || null;

  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0]);
  const [coords, setCoords] = useState(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [locError, setLocError] = useState(null);
  const [triggering, setTriggering] = useState(false);

  const [activeSos, setActiveSos] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [backendStatus, setBackendStatus] = useState(null);

  const loadGpsAndActive = useCallback(async () => {
    const [health, existing, savedLoc] = await Promise.all([
      checkBackendHealth(),
      emergencySosService.getEmergencyRequests().catch(() => []),
      locationService.getSavedLocation(),
    ]);
    setBackendStatus(health);
    if (savedLoc) {
      setCoords({ latitude: savedLoc.latitude, longitude: savedLoc.longitude });
      setLocationLabel(savedLoc.label || '');
    }

    const openSos = (existing || []).find(
      (r) => !['PATIENT_ARRIVED', 'CANCELLED'].includes(r.status)
    );
    if (openSos) {
      setActiveSos(openSos.backendConfirmed ? await emergencySosService.getEmergencyRequestById(openSos.id).catch(() => openSos) : openSos);
    }

    const perm = await locationService.getPermissionStatus();
    if (perm.granted) {
      const gps = await locationService.getCurrentGpsLocation({ askPermission: false });
      if (gps.ok) {
        setCoords({ latitude: gps.location.latitude, longitude: gps.location.longitude });
        setLocationLabel(gps.location.label);
        setLocError(null);
      }
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => loadGpsAndActive());
  }, [loadGpsAndActive]);

  // Subscribe to FastAPI WebSocket live updates + REST fallback polling while SOS is active
  useEffect(() => {
    if (!activeSos?.id || !activeSos.backendConfirmed) return undefined;
    if (['PATIENT_ARRIVED', 'CANCELLED'].includes(activeSos.status)) return undefined;

    let active = true;
    const syncOnce = async () => {
      try {
        const [latest, track] = await Promise.all([
          emergencySosService.getEmergencyRequestById(activeSos.id),
          emergencySosService.getLiveTracking(activeSos.id),
        ]);
        if (active && latest) setActiveSos(latest);
        if (active && track) setTracking(track);
      } catch {
        // Retain last known status and let user retry
      }
    };

    syncOnce();
    const wsSub = emergencySosService.subscribeEmergencyLiveUpdates(activeSos.id, {
      onMessage: (msg) => {
        if (!active || !msg) return;
        if (msg.event === 'snapshot' && msg.data) {
          setTracking(msg.data);
          if (msg.data.emergency) {
            setActiveSos((prev) => ({ ...prev, ...msg.data.emergency, backendConfirmed: true }));
          }
        } else if (msg.event === 'ambulance.location' && msg.data) {
          setTracking((prev) => ({
            ...(prev || {}),
            etaMinutes: msg.data.etaMinutes ?? prev?.etaMinutes ?? null,
            distanceKm: msg.data.distanceKm ?? prev?.distanceKm ?? null,
            ambulance: prev?.ambulance
              ? {
                  ...prev.ambulance,
                  coordinates: msg.data.coordinates,
                  lastLocationAt: msg.data.recordedAt,
                }
              : prev?.ambulance,
            history: [...(prev?.history || []), msg.data],
          }));
        } else if (
          (msg.event === 'emergency.updated' || msg.event === 'emergency.escalated') &&
          msg.data
        ) {
          setActiveSos((prev) => ({ ...prev, ...msg.data, backendConfirmed: true }));
        }
      },
    });

    const timer = setInterval(syncOnce, 6000);
    return () => {
      active = false;
      clearInterval(timer);
      wsSub.close();
    };
  }, [activeSos?.id, activeSos?.backendConfirmed, activeSos?.status]);

  const handleRefreshGps = async () => {
    setLocError(null);
    const gps = await locationService.getCurrentGpsLocation({ askPermission: true });
    if (gps.ok) {
      setCoords({ latitude: gps.location.latitude, longitude: gps.location.longitude });
      setLocationLabel(gps.location.label);
    } else {
      setLocError(gps.error);
    }
  };

  const handleTriggerSos = async () => {
    setTriggering(true);
    try {
      let useCoords = coords;
      let useLabel = locationLabel;
      if (!useCoords) {
        const gps = await locationService.getCurrentGpsLocation({ askPermission: true });
        if (gps.ok) {
          useCoords = { latitude: gps.location.latitude, longitude: gps.location.longitude };
          useLabel = gps.location.label;
          setCoords(useCoords);
          setLocationLabel(useLabel);
        }
      }
      if (!useCoords) {
        Alert.alert(
          'Location Required',
          'GPS permission was denied. Please enable GPS or set your location in Nearby Hospitals first.'
        );
        return;
      }

      const created = await emergencySosService.triggerSos({
        profile,
        emergencySettings,
        coordinates: useCoords,
        locationText: useLabel,
        emergencyType,
        preferredHospitalId,
      });
      setActiveSos(created);
      await refreshAll();
    } catch (err) {
      Alert.alert('SOS Error', err.message || 'Unable to create emergency request.');
    } finally {
      setTriggering(false);
    }
  };

  const handleCancelSos = async () => {
    if (!activeSos) return;
    const cancelled = await emergencySosService.cancelSos(activeSos.id);
    setActiveSos(cancelled);
    setTracking(null);
  };

  const callPhone = (number, label) => {
    Linking.openURL(`tel:${number}`).catch(() => {
      Alert.alert(label, `Dial ${number}`);
    });
  };

  const qrString = useMemo(() => {
    if (!activeSos?.emergencyQrToken || !activeSos?.consentAuthorizedMedical) return null;
    return JSON.stringify({
      app: 'HealthMate',
      mode: 'AUTHORIZED_EMERGENCY_SOS',
      requestId: activeSos.id,
      token: activeSos.emergencyQrToken,
      ...(!activeSos.backendConfirmed ? activeSos.consentAuthorizedMedical : {}),
    });
  }, [activeSos]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline="Emergency Assistance"
        title="Emergency SOS"
        subtitle="Consent-based dispatch & live tracking"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Always-available Direct Call Fallbacks */}
        <View style={styles.callRow}>
          <PrimaryButton
            title="Call 911 / Emergency"
            danger
            size="sm"
            icon={<PhoneCall size={15} color={COLORS.textInverse} />}
            onPress={() => callPhone('911', 'Emergency Services')}
            style={{ flex: 1 }}
          />
          {profile?.emergencyContactPhone ? (
            <SecondaryButton
              title={`Call ${profile.emergencyContactName?.split(' ')[0] || 'Contact'}`}
              variant="outlineDanger"
              size="sm"
              icon={<PhoneCall size={15} color={COLORS.danger} />}
              onPress={() => callPhone(profile.emergencyContactPhone, 'Emergency Contact')}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>

        {!activeSos || ['PATIENT_ARRIVED', 'CANCELLED'].includes(activeSos.status) ? (
          <>
            <Card style={styles.card}>
              <Text style={TYPOGRAPHY.h2}>Activate Emergency SOS</Text>
              <Text style={styles.helpText}>
                Shares your current GPS location and consent-authorized Emergency Card QR with the
                nearest open emergency hospital when backend dispatch is active.
              </Text>

              <View style={styles.gpsBox}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.gpsTitle}>
                    {coords ? 'Current GPS Location Ready' : 'GPS Location Needed'}
                  </Text>
                  <Text style={TYPOGRAPHY.caption}>
                    {coords
                      ? `${locationLabel || 'GPS Coordinates'} (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)})`
                      : locError || 'Tap Detect GPS to share your location'}
                  </Text>
                </View>
                <TouchableOpacity onPress={handleRefreshGps} style={styles.gpsChip}>
                  <LocateFixed size={14} color={COLORS.primary} />
                  <Text style={styles.gpsChipText}>Detect GPS</Text>
                </TouchableOpacity>
              </View>

              <ChipSelector
                label="Emergency Type"
                options={EMERGENCY_TYPES}
                value={emergencyType}
                onChange={setEmergencyType}
              />

              <View style={styles.consentNotice}>
                <ShieldCheck size={16} color={COLORS.primary} />
                <Text style={styles.consentText}>
                  QR consent: {emergencySettings?.consentGranted !== false ? 'Enabled' : 'Paused'}.
                  Full medical records remain private.
                </Text>
              </View>

              {backendStatus && !backendStatus.reachable ? (
                <View style={styles.offlineBanner}>
                  <Text style={styles.offlineText}>
                    Backend dispatch server is currently offline. Triggering SOS will log locally
                    without fabricating hospital notification.
                  </Text>
                  <TouchableOpacity
                    onPress={() => navigation.navigate('StaffPortalAuth', { defaultRole: 'PATIENT' })}
                  >
                    <Text style={styles.connectLink}>Connect Backend Session</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              <PrimaryButton
                title="Trigger Emergency SOS"
                danger
                loading={triggering}
                icon={<ShieldAlert size={18} color={COLORS.textInverse} />}
                onPress={handleTriggerSos}
              />
            </Card>
          </>
        ) : (
          <>
            {/* Active SOS Status Card */}
            <Card style={styles.card}>
              <View style={styles.sosHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sosId}>Request ID: {activeSos.id}</Text>
                  <Text style={TYPOGRAPHY.h2}>{activeSos.emergencyType}</Text>
                  <Text style={TYPOGRAPHY.caption}>
                    Triggered {formatTimestamp(activeSos.createdAt)}
                  </Text>
                </View>
                <StatusBadge
                  label={SOS_STATUS_LABELS[activeSos.status] || activeSos.status}
                  tone={activeSos.backendConfirmed ? 'danger' : 'warning'}
                  showDot
                />
              </View>

              <SosTimeline
                status={activeSos.status}
                backendConfirmed={Boolean(activeSos.backendConfirmed)}
                rejectionReason={activeSos.rejectionReason}
              />

              {activeSos.assignedHospital ? (
                <View style={styles.assignedBox}>
                  <Text style={styles.assignedLabel}>Assigned Hospital</Text>
                  <Text style={TYPOGRAPHY.h3}>{activeSos.assignedHospital.name}</Text>
                  <Text style={TYPOGRAPHY.caption}>{activeSos.assignedHospital.address}</Text>
                  {activeSos.hospitalReadinessNotes ? (
                    <Text style={styles.readinessText}>
                      ER Readiness: {activeSos.hospitalReadinessNotes}
                    </Text>
                  ) : null}
                </View>
              ) : activeSos.nearbyCandidates?.length > 0 ? (
                <View style={styles.fallbackBox}>
                  <Text style={styles.assignedLabel}>
                    Nearest Open Emergency Hospitals (Direct Contact)
                  </Text>
                  {activeSos.nearbyCandidates.map((cand) => (
                    <View key={cand.id} style={styles.candRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={TYPOGRAPHY.bodyMedium}>{cand.name}</Text>
                        <Text style={TYPOGRAPHY.caption}>
                          {cand.distanceKm !== null ? `${cand.distanceKm} km • ` : ''}
                          {cand.bedSummary?.availableBeds ?? 0} beds free
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => callPhone(cand.phone, cand.name)}
                        style={styles.callMiniBtn}
                      >
                        <PhoneCall size={13} color={COLORS.danger} />
                        <Text style={styles.callMiniText}>Call</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}

              <View style={styles.sosActionsRow}>
                <SecondaryButton
                  title="Retry / Sync"
                  size="sm"
                  icon={<RefreshCw size={14} color={COLORS.primary} />}
                  onPress={loadGpsAndActive}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  title="Cancel SOS"
                  size="sm"
                  variant="outlineDanger"
                  onPress={handleCancelSos}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>

            {/* Live Ambulance Tracking Card (when assigned) */}
            {activeSos.assignedAmbulance ? (
              <Card style={styles.card}>
                <View style={styles.ambHead}>
                  <Ambulance size={20} color={COLORS.danger} />
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h3}>
                      Ambulance {activeSos.assignedAmbulance.vehicleNumber}
                    </Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {activeSos.assignedAmbulance.driverName} • {activeSos.assignedAmbulance.category}
                      {tracking?.etaMinutes ? ` • ETA ~${tracking.etaMinutes} min` : ''}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() =>
                      callPhone(activeSos.assignedAmbulance.driverPhone, 'Ambulance Crew')
                    }
                    style={styles.callMiniBtn}
                  >
                    <PhoneCall size={14} color={COLORS.danger} />
                    <Text style={styles.callMiniText}>Call</Text>
                  </TouchableOpacity>
                </View>

                <HospitalMapCanvas
                  hospitals={activeSos.assignedHospital ? [activeSos.assignedHospital] : []}
                  userCoordinates={activeSos.coordinates}
                  ambulanceCoordinates={tracking?.ambulance?.coordinates || null}
                  selectedHospitalId={activeSos.assignedHospital?.id}
                  height={190}
                />

                {!tracking?.ambulance?.coordinates ? (
                  <Text style={TYPOGRAPHY.caption}>
                    Waiting for authenticated GPS fix from ambulance device.
                  </Text>
                ) : null}
              </Card>
            ) : null}

            {/* Scoped Emergency QR */}
            {qrString ? (
              <Card style={styles.qrCard}>
                <Text style={TYPOGRAPHY.h3}>Time-Limited Responder QR Summary</Text>
                <Text style={TYPOGRAPHY.caption}>
                  Token: {activeSos.emergencyQrToken}
                </Text>
                <View style={styles.qrWrap}>
                  <QRCode value={qrString} size={136} color={COLORS.navyPrimary} backgroundColor="#FFFFFF" />
                </View>
              </Card>
            ) : null}
          </>
        )}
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
  callRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  card: {
    marginBottom: SPACING.lg,
    gap: SPACING.md,
  },
  helpText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  gpsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  gpsTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  gpsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  gpsChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  consentNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  offlineBanner: {
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 6,
  },
  offlineText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.warningText,
    lineHeight: 17,
  },
  connectLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  sosHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  sosId: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  assignedBox: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 3,
  },
  assignedLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
    textTransform: 'uppercase',
  },
  readinessText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.secondaryDark,
    marginTop: 4,
  },
  fallbackBox: {
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
  },
  candRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  callMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  callMiniText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  sosActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  ambHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  qrCard: {
    alignItems: 'center',
    gap: 6,
    marginBottom: SPACING.xl,
  },
  qrWrap: {
    padding: SPACING.md,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
}));
