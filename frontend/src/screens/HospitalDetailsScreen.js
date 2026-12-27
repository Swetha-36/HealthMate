import React, { useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BedDouble,
  Building2,
  Clock,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  Stethoscope,
  Wrench,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { hospitalService } from '../services/hospitalService';
import { calculateDistanceKm } from '../services/doctorService';
import { locationService } from '../services/locationService';
import { getHospitalGallerySources } from '../utils/hospitalMedia';
import { getSystemMeta } from '../features/medicalSystems/medicalSystemsCatalog';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import StatusBadge from '../components/common/StatusBadge';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import EmptyState from '../components/common/EmptyState';
import SkeletonLoader from '../components/common/SkeletonLoader';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import HospitalPhoto from '../components/hospitals/HospitalPhoto';
import HospitalMapCanvas, { openExternalMapDirections } from '../components/hospitals/HospitalMapCanvas';

export default function HospitalDetailsScreen({ navigation, route }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { hospitalId, userCoordinates: passedUserCoords = null } = route.params || {};

  const [hospital, setHospital] = useState(null);
  const [userCoordinates, setUserCoordinates] = useState(passedUserCoords);
  const [routeSummary, setRouteSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      let resolvedCoords = passedUserCoords ? { ...passedUserCoords } : null;
      if (!resolvedCoords) {
        const saved = await locationService.getSavedLocation();
        if (saved) {
          resolvedCoords = { latitude: saved.latitude, longitude: saved.longitude };
        } else {
          const perm = await locationService.getPermissionStatus();
          if (perm.granted) {
            const gps = await locationService.getCurrentGpsLocation({ askPermission: false });
            if (gps.ok) {
              resolvedCoords = {
                latitude: gps.location.latitude,
                longitude: gps.location.longitude,
              };
            }
          }
        }
      }
      if (active && resolvedCoords) {
        setUserCoordinates(resolvedCoords);
      }

      const raw = await hospitalService.getHospitalById(hospitalId, {
        userCoordinates: resolvedCoords,
      });
      if (!active) return;

      let hydrated = raw ? { ...raw } : null;
      if (hydrated && resolvedCoords && hydrated.coordinates && typeof hydrated.distanceKm !== 'number') {
        hydrated = {
          ...hydrated,
          distanceKm: calculateDistanceKm(resolvedCoords, hydrated.coordinates),
        };
      }

      // Enrich with real Google Places photo & status when backend Google Maps is configured
      if (hydrated?.coordinates && !hydrated.photoUrl) {
        try {
          const placesRes = await hospitalService.resolveHospitalPlacePhoto({
            name: hydrated.name,
            latitude: hydrated.coordinates.latitude,
            longitude: hydrated.coordinates.longitude,
          });
          if (active && placesRes?.resolved?.photoUrl) {
            hydrated = {
              ...hydrated,
              photoUrl: placesRes.resolved.photoUrl,
              isOpen:
                typeof placesRes.resolved.openNow === 'boolean'
                  ? placesRes.resolved.openNow
                  : hydrated.isOpen,
            };
          }
        } catch {
          // Use existing hospital photo / distinct local fallback when backend Maps is inactive
        }
      }

      if (active) {
        setHospital(hydrated);
        setLoading(false);
      }

      if (hydrated?.coordinates && resolvedCoords) {
        hospitalService
          .computeGoogleRoute({
            originLatitude: resolvedCoords.latitude,
            originLongitude: resolvedCoords.longitude,
            destinationLatitude: hydrated.coordinates.latitude,
            destinationLongitude: hydrated.coordinates.longitude,
          })
          .then((r) => {
            if (active && r?.route) setRouteSummary(r.route);
          })
          .catch(() => {});
      }
    };

    loadAll().catch(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [hospitalId, passedUserCoords]);

  const handleCall = (phone) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() => {
      Alert.alert('Hospital Phone', phone);
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Hospital Details" onBack={() => navigation.goBack()} />
        <View style={styles.pad}>
          <SkeletonLoader rows={4} />
        </View>
      </SafeAreaView>
    );
  }

  if (!hospital) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Hospital Details" onBack={() => navigation.goBack()} />
        <View style={styles.pad}>
          <EmptyState
            icon={<Building2 size={ICON_SIZES.lg} color={COLORS.primary} />}
            title="Hospital Not Found"
            message="This hospital profile could not be loaded."
          />
        </View>
      </SafeAreaView>
    );
  }

  const activeFacilities = (hospital.facilities || []).filter(
    (f) => typeof f === 'string' || f?.available !== false
  );
  const gallerySources = getHospitalGallerySources(hospital);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline={hospital.city || 'Hospital Profile'}
        title={hospital.name}
        subtitle={hospital.operatingHours}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Overview & Emergency Status */}
        <View style={styles.heroCard}>
          <HospitalPhoto
            hospital={hospital}
            width="100%"
            height={168}
            borderRadius={RADIUS.md}
            iconSize={34}
            style={styles.heroBannerPhoto}
          />
          <View style={styles.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroName}>{hospital.name}</Text>
              {hospital.facilityType ? (
                <Text style={styles.heroFacilityType}>{hospital.facilityType}</Text>
              ) : null}
              <View style={styles.heroBadges}>
                <StatusBadge
                  label={hospital.isOpen ? 'Open' : 'Closed'}
                  tone={hospital.isOpen ? 'success' : 'neutral'}
                />
                {typeof hospital.distanceKm === 'number' ? (
                  <StatusBadge label={`${hospital.distanceKm} km away`} tone="info" />
                ) : null}
                <StatusBadge
                  label={
                    hospital.emergencyAvailable
                      ? 'Emergency Dept Active'
                      : 'No 24/7 Emergency'
                  }
                  tone={hospital.emergencyAvailable ? 'danger' : 'neutral'}
                />
              </View>
              <View style={styles.heroSystemsRow}>
                {(hospital.supportedSystems?.length
                  ? hospital.supportedSystems
                  : ['allopathy']
                ).map((sysKey) => (
                  <View key={sysKey} style={styles.heroSystemPill}>
                    <Text style={styles.heroSystemText}>
                      {getSystemMeta(sysKey).shortLabel}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>

          {hospital.description ? (
            <Text style={styles.heroDesc}>{hospital.description}</Text>
          ) : null}

          <View style={styles.heroActions}>
            <SecondaryButton
              title="Call Hospital"
              size="sm"
              variant="soft"
              icon={<Phone size={15} color={COLORS.primary} />}
              onPress={() => handleCall(hospital.phone)}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              title="Navigate"
              size="sm"
              icon={<Navigation size={15} color={COLORS.textInverse} />}
              onPress={() =>
                openExternalMapDirections(
                  hospital.coordinates,
                  `${hospital.name}, ${hospital.address}`
                )
              }
              style={{ flex: 1 }}
            />
            {hospital.emergencyAvailable ? (
              <PrimaryButton
                title="SOS"
                danger
                size="sm"
                icon={<ShieldAlert size={15} color={COLORS.textInverse} />}
                onPress={() =>
                  navigation.navigate('EmergencySos', {
                    preferredHospitalId: hospital.id,
                  })
                }
                style={{ flex: 0.9 }}
              />
            ) : null}
          </View>
        </View>

        {/* Hospital Photos Gallery */}
        {gallerySources.length > 0 ? (
          <>
            <Text style={styles.sectionTitle}>Hospital Photos</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photosRow}
            >
              {gallerySources.map((photo) => (
                <View key={photo.id} style={styles.photoCard}>
                  <HospitalPhoto
                    hospital={hospital}
                    sourceOverride={photo.source}
                    width="100%"
                    height={108}
                    borderRadius={0}
                  />
                  {photo.caption ? (
                    <Text style={styles.photoCaption} numberOfLines={1}>
                      {photo.caption}
                    </Text>
                  ) : null}
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}

        {/* Interactive Google Map & Contact Info */}
        <Text style={styles.sectionTitle}>Location & Navigation</Text>
        <HospitalMapCanvas
          hospitals={[hospital]}
          userCoordinates={userCoordinates}
          selectedHospitalId={hospital.id}
          routePolyline={routeSummary?.encodedPolyline || null}
          routeSummary={routeSummary}
          height={220}
        />

        <Card style={styles.card}>
          <View style={styles.contactRow}>
            <MapPin size={16} color={COLORS.primary} />
            <Text style={styles.contactText}>
              {hospital.address}, {hospital.city}
              {hospital.pinCode ? ` - ${hospital.pinCode}` : ''}
            </Text>
          </View>
          <View style={styles.contactRow}>
            <Phone size={16} color={COLORS.primary} />
            <Text style={styles.contactText}>{hospital.phone}</Text>
          </View>
          <View style={styles.contactRow}>
            <Clock size={16} color={COLORS.primary} />
            <Text style={styles.contactText}>{hospital.operatingHours}</Text>
          </View>
          <SecondaryButton
            title="Get Directions in Maps"
            size="sm"
            onPress={() =>
              openExternalMapDirections(
                hospital.coordinates,
                `${hospital.name}, ${hospital.address}`
              )
            }
          />
        </Card>

        {/* Bed & ICU Availability */}
        <Text style={styles.sectionTitle}>Beds & ICU Availability</Text>
        <View style={styles.bedsRow}>
          {(hospital.beds || []).map((bed) => (
            <Card key={bed.category} style={styles.bedCard} padding={SPACING.md}>
              <BedDouble
                size={18}
                color={bed.availableBeds > 0 ? COLORS.primary : COLORS.danger}
              />
              <Text style={styles.bedCount}>{bed.availableBeds}</Text>
              <Text style={styles.bedLabel}>{bed.category}</Text>
              <Text style={styles.bedSub}>of {bed.totalBeds} total</Text>
            </Card>
          ))}
        </View>

        {/* Facilities */}
        <Text style={styles.sectionTitle}>Hospital Facilities</Text>
        <Card style={styles.card}>
          {activeFacilities.length === 0 ? (
            <Text style={TYPOGRAPHY.body}>No facilities listed yet.</Text>
          ) : (
            <View style={styles.facilityWrap}>
              {activeFacilities.map((f) => {
                const label = typeof f === 'string' ? f : f.label;
                const key = typeof f === 'string' ? f : f.code || label;
                return (
                  <View key={key} style={styles.facilityChip}>
                    <Text style={styles.facilityChipText}>{label}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {/* Equipment */}
        <Text style={styles.sectionTitle}>Medical Equipment</Text>
        <Card style={styles.card}>
          {!hospital.equipment?.length ? (
            <Text style={TYPOGRAPHY.body}>No equipment inventory published yet.</Text>
          ) : (
            hospital.equipment.map((eq, idx) => (
              <View
                key={eq.id || eq.name}
                style={[styles.eqRow, idx < hospital.equipment.length - 1 && styles.eqBorder]}
              >
                <Wrench size={15} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={TYPOGRAPHY.h3}>{eq.name}</Text>
                  <Text style={TYPOGRAPHY.caption}>
                    {eq.category} • {eq.availableQuantity}/{eq.totalQuantity} available
                  </Text>
                </View>
                <StatusBadge
                  label={eq.status}
                  tone={eq.status === 'Operational' ? 'success' : 'warning'}
                />
              </View>
            ))
          )}
        </Card>

        {/* Doctors at This Hospital */}
        <Text style={styles.sectionTitle}>
          Doctors ({hospital.totalDoctors || 0} Total • {hospital.availableDoctorsCount || 0} Active)
        </Text>
        {!hospital.doctors?.length ? (
          <EmptyState
            icon={<Stethoscope size={ICON_SIZES.lg} color={COLORS.primary} />}
            title="No doctors linked yet"
            message="Hospital administrators can assign specialists to this hospital."
          />
        ) : (
          hospital.doctors.map((doc) => {
            const docSys = getSystemMeta(doc.medicalSystemKey || 'allopathy');
            return (
              <Card key={doc.id} style={styles.docCard}>
                <View style={styles.docRow}>
                  <DoctorAvatar
                    doctorId={doc.id}
                    name={doc.fullName}
                    photoUrl={doc.photoUrl}
                    size={48}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={TYPOGRAPHY.h3}>{doc.fullName}</Text>
                    <Text style={styles.docSpec}>
                      {docSys.shortLabel} · {doc.specialization}
                    </Text>
                    <Text style={TYPOGRAPHY.caption}>
                      {doc.degreeQualification ? `${doc.degreeQualification} • ` : ''}
                      {doc.consultationTimings || '09:00 AM - 05:00 PM'}
                    </Text>
                  </View>
                  {doc.emergencyAvailable ? (
                    <StatusBadge label="Emergency" tone="danger" />
                  ) : null}
                </View>
                <View style={styles.docActions}>
                  <SecondaryButton
                    title="Doctor Profile"
                    size="sm"
                    onPress={() => navigation.navigate('DoctorProfile', { doctorId: doc.id })}
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Book Visit"
                    size="sm"
                    onPress={() => navigation.navigate('BookAppointment', { doctorId: doc.id })}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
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
  },
  heroCard: {
    backgroundColor: COLORS.navyPrimary,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.xl,
    ...SHADOWS.card,
  },
  heroBannerPhoto: {
    marginBottom: SPACING.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  logo: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
  },
  logoPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.navyMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textOnDark,
    marginBottom: 4,
  },
  heroFacilityType: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.tealOnDark,
    marginBottom: 6,
  },
  heroSystemsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  heroSystemPill: {
    backgroundColor: COLORS.navyMuted,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  heroSystemText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.tealOnDark,
  },
  heroBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroDesc: {
    fontSize: 13,
    color: COLORS.textMutedOnDark,
    lineHeight: 19,
    marginTop: SPACING.md,
  },
  heroActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: SPACING.sm,
  },
  photosRow: {
    gap: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  photoCard: {
    width: 170,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  photoImg: {
    width: '100%',
    height: 100,
  },
  photoCaption: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
    padding: 6,
  },
  card: {
    marginBottom: SPACING.xl,
    gap: SPACING.sm,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  contactText: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  bedsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.xl,
  },
  bedCard: {
    flex: 1,
    alignItems: 'center',
  },
  bedCount: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  bedLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  bedSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  facilityWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  facilityChip: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    borderRadius: RADIUS.full,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  facilityChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.secondaryDark,
  },
  eqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  eqBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  docCard: {
    marginBottom: SPACING.md,
    gap: SPACING.md,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  docSpec: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primary,
  },
  docActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
}));
