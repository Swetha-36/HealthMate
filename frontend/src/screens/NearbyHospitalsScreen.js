import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Building2,
  List,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react-native';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { PEDIATRIC_SPECIALTIES } from '../constants/childcareData';
import { useAppData } from '../hooks/useAppData';
import { DEFAULT_HOSPITAL_FACILITIES, hospitalService } from '../services/hospitalService';
import { locationService } from '../services/locationService';
import SystemSelectorStrip from '../features/medicalSystems/components/SystemSelectorStrip';
import AppHeader from '../components/common/AppHeader';
import CareModeToggle from '../components/common/CareModeToggle';
import SearchBar from '../components/common/SearchBar';
import CustomInput from '../components/common/CustomInput';
import EmptyState from '../components/common/EmptyState';
import SkeletonLoader from '../components/common/SkeletonLoader';
import PrimaryButton from '../components/common/PrimaryButton';
import HospitalCard from '../components/hospitals/HospitalCard';
import HospitalMapCanvas from '../components/hospitals/HospitalMapCanvas';

const DISTANCE_OPTIONS = [
  { label: 'Any Distance', value: null },
  { label: '≤ 3 km', value: 3 },
  { label: '≤ 5 km', value: 5 },
  { label: '≤ 15 km', value: 15 },
];

export default function NearbyHospitalsScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const {
    hospitals: seededHospitals,
    childcareEnabled,
    setChildcareMode,
  } = useAppData();

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'map'
  const [searchQuery, setSearchQuery] = useState('');
  const [cityOrPin, setCityOrPin] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [maxDistanceKm, setMaxDistanceKm] = useState(null);
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [minBeds, setMinBeds] = useState(0);
  const [facilityCode, setFacilityCode] = useState('');
  const [specialization, setSpecialization] = useState('All');
  const [medicalSystem, setMedicalSystem] = useState(
    route?.params?.medicalSystem || 'all'
  );
  const [integratedOnly, setIntegratedOnly] = useState(false);

  const [userLocation, setUserLocation] = useState(null);
  const [locationNotice, setLocationNotice] = useState(null);
  const [locating, setLocating] = useState(false);
  const [selectedMapHospitalId, setSelectedMapHospitalId] = useState(null);

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedRoute, setSelectedRoute] = useState(null);

  const specializations = useMemo(() => {
    if (childcareEnabled) {
      return ['All', ...PEDIATRIC_SPECIALTIES.map((s) => s.specialization)];
    }
    const set = new Set();
    (seededHospitals || []).forEach((h) => {
      (h.doctors || []).forEach((d) => {
        if (d.specialization) set.add(d.specialization);
      });
    });
    return ['All', ...Array.from(set).sort()];
  }, [seededHospitals, childcareEnabled]);

  useEffect(() => {
    if (route?.params?.medicalSystem !== undefined) {
      const targetSys = String(route.params.medicalSystem || 'all').toLowerCase();
      const frame = requestAnimationFrame(() => {
        setChildcareMode(false);
        setMedicalSystem(targetSys);
        navigation.setParams({ medicalSystem: undefined });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (route?.params?.childcareMode !== undefined) {
      const target = Boolean(route.params.childcareMode);
      const frame = requestAnimationFrame(() => {
        setChildcareMode(target);
        setSpecialization('All');
        navigation.setParams({ childcareMode: undefined });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [route?.params?.childcareMode, route?.params?.medicalSystem, navigation, setChildcareMode]);

  const loadInitialLocationOnce = useCallback(async () => {
    const saved = await locationService.getSavedLocation();
    if (saved) {
      setUserLocation(saved);
      return;
    }
    // Check permission status once without repeatedly prompting on denial
    const perm = await locationService.getPermissionStatus();
    if (perm.granted) {
      const gps = await locationService.getCurrentGpsLocation({ askPermission: false });
      if (gps.ok) {
        setUserLocation(gps.location);
      } else {
        setLocationNotice(gps.error);
      }
    } else if (perm.status === 'denied') {
      setLocationNotice(
        'Location permission was denied. Enter your city, area, or PIN code below.'
      );
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(() => loadInitialLocationOnce());
  }, [loadInitialLocationOnce]);

  const fetchHospitals = useCallback(async () => {
    setLoading(true);
    try {
      const searchFn = childcareEnabled
        ? hospitalService.searchPediatricHospitals.bind(hospitalService)
        : hospitalService.searchHospitals.bind(hospitalService);
      const list = await searchFn({
        query: searchQuery,
        cityOrPin,
        userCoordinates: userLocation
          ? { latitude: userLocation.latitude, longitude: userLocation.longitude }
          : null,
        maxDistanceKm,
        emergencyOnly,
        openOnly,
        minAvailableBeds: minBeds,
        facilityCode,
        specialization,
        medicalSystem,
        integratedOnly,
      });
      setResults(list);
      if (list.length > 0 && !list.some((h) => h.id === selectedMapHospitalId)) {
        setSelectedMapHospitalId(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [
    childcareEnabled,
    searchQuery,
    cityOrPin,
    userLocation,
    maxDistanceKm,
    emergencyOnly,
    openOnly,
    minBeds,
    facilityCode,
    specialization,
    medicalSystem,
    integratedOnly,
    selectedMapHospitalId,
  ]);

  useEffect(() => {
    Promise.resolve().then(() => fetchHospitals());
  }, [fetchHospitals]);

  // Fetch real Google Routes API polyline when Maps backend is configured & Map View active
  useEffect(() => {
    if (viewMode !== 'map' || !userLocation || !selectedMapHospitalId) return undefined;
    const selectedHosp = results.find((h) => h.id === selectedMapHospitalId);
    if (!selectedHosp?.coordinates) return undefined;

    let active = true;
    hospitalService
      .computeGoogleRoute({
        originLatitude: userLocation.latitude,
        originLongitude: userLocation.longitude,
        destinationLatitude: selectedHosp.coordinates.latitude,
        destinationLongitude: selectedHosp.coordinates.longitude,
      })
      .then((res) => {
        if (active && res?.route) setSelectedRoute(res.route);
      })
      .catch(() => {
        if (active) setSelectedRoute(null);
      });
    return () => {
      active = false;
    };
  }, [viewMode, userLocation, selectedMapHospitalId, results]);

  const handleDetectGps = async () => {
    setLocating(true);
    setLocationNotice(null);
    try {
      const gps = await locationService.getCurrentGpsLocation({ askPermission: true });
      if (gps.ok) {
        setUserLocation(gps.location);
        setCityOrPin('');
      } else {
        setLocationNotice(gps.error);
      }
    } finally {
      setLocating(false);
    }
  };

  const handleApplyManualLocation = async () => {
    if (!cityOrPin.trim()) return;
    const matched = await locationService.resolveManualQuery(cityOrPin, seededHospitals);
    if (matched) {
      setUserLocation(matched);
      setLocationNotice(null);
    }
  };

  const activeFiltersCount = [
    maxDistanceKm !== null,
    emergencyOnly,
    openOnly,
    minBeds > 0,
    Boolean(facilityCode),
    specialization !== 'All',
    medicalSystem !== 'all',
    integratedOnly,
  ].filter(Boolean).length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        overline={childcareEnabled ? 'Childcare Hospitals' : 'Hospital Discovery'}
        title={childcareEnabled ? 'Children’s Hospitals' : 'Nearby Hospitals'}
        subtitle={
          userLocation?.label
            ? `Near ${userLocation.label}`
            : 'Enable GPS or search by city, area, or PIN'
        }
        onBack={() => navigation.goBack()}
        rightAction={
          <TouchableOpacity
            onPress={() => navigation.navigate('EmergencySos')}
            style={styles.sosHeaderBtn}
            accessibilityRole="button"
          >
            <ShieldAlert size={15} color={COLORS.textInverse} />
            <Text style={styles.sosHeaderText}>SOS</Text>
          </TouchableOpacity>
        }
      />

      <View style={{ paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm + 2 }}>
        <CareModeToggle
          childcareEnabled={childcareEnabled}
          onSelectMode={(next) => {
            setChildcareMode(next);
            setSpecialization('All');
          }}
        />
      </View>

      <FlatList
        data={loading ? [] : results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            {/* Location Bar */}
            <View style={styles.locationCard}>
              <View style={styles.locationTopRow}>
                <View style={styles.locationTitleRow}>
                  <MapPin size={16} color={COLORS.primary} />
                  <Text style={styles.locationLabel} numberOfLines={1}>
                    {userLocation?.label || 'No GPS location set yet'}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={handleDetectGps}
                  disabled={locating}
                  style={styles.gpsBtn}
                  accessibilityRole="button"
                >
                  <LocateFixed size={14} color={COLORS.primary} />
                  <Text style={styles.gpsBtnText}>
                    {locating ? 'Locating...' : 'Use GPS'}
                  </Text>
                </TouchableOpacity>
              </View>

              {locationNotice ? (
                <Text style={styles.locationNotice}>{locationNotice}</Text>
              ) : null}

              <View style={styles.manualRow}>
                <CustomInput
                  value={cityOrPin}
                  onChangeText={setCityOrPin}
                  placeholder="Enter city, area, or PIN code (e.g. 62701)"
                  style={{ flex: 1, marginBottom: 0 }}
                />
                <PrimaryButton
                  title="Set"
                  size="sm"
                  onPress={handleApplyManualLocation}
                />
              </View>
            </View>

            {/* Search + View Toggle + Filter Trigger */}
            <View style={styles.searchRow}>
              <SearchBar
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search hospital, facility, or specialist..."
                style={{ flex: 1 }}
              />
              <TouchableOpacity
                onPress={() => setShowFilters((v) => !v)}
                style={[styles.filterBtn, activeFiltersCount > 0 && styles.filterBtnActive]}
                accessibilityRole="button"
                accessibilityLabel="Filter hospitals"
              >
                <SlidersHorizontal
                  size={18}
                  color={activeFiltersCount > 0 ? COLORS.textInverse : COLORS.textPrimary}
                />
              </TouchableOpacity>
            </View>

            {/* Multi-System Filter Strip */}
            {!childcareEnabled ? (
              <View style={{ marginBottom: SPACING.sm }}>
                <SystemSelectorStrip
                  selectedSystem={medicalSystem}
                  onSelect={setMedicalSystem}
                />
              </View>
            ) : null}

            {/* View Switcher & Quick Emergency Filter */}
            <View style={styles.toolbarRow}>
              <View style={styles.viewTabs}>
                <TouchableOpacity
                  onPress={() => setViewMode('list')}
                  style={[styles.viewTab, viewMode === 'list' && styles.viewTabActive]}
                >
                  <List
                    size={14}
                    color={viewMode === 'list' ? COLORS.textInverse : COLORS.textSecondary}
                  />
                  <Text
                    style={[
                      styles.viewTabText,
                      viewMode === 'list' && styles.viewTabTextActive,
                    ]}
                  >
                    List ({results.length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setViewMode('map')}
                  style={[styles.viewTab, viewMode === 'map' && styles.viewTabActive]}
                >
                  <MapIcon
                    size={14}
                    color={viewMode === 'map' ? COLORS.textInverse : COLORS.textSecondary}
                  />
                  <Text
                    style={[
                      styles.viewTabText,
                      viewMode === 'map' && styles.viewTabTextActive,
                    ]}
                  >
                    Map
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={() => setEmergencyOnly((v) => !v)}
                style={[styles.quickChip, emergencyOnly && styles.quickChipDanger]}
              >
                <Text
                  style={[
                    styles.quickChipText,
                    emergencyOnly && styles.quickChipTextDanger,
                  ]}
                >
                  Emergency Dept
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setOpenOnly((v) => !v)}
                style={[styles.quickChip, openOnly && styles.quickChipTeal]}
              >
                <Text
                  style={[styles.quickChipText, openOnly && styles.quickChipTextTeal]}
                >
                  Open Now
                </Text>
              </TouchableOpacity>

              {!childcareEnabled ? (
                <TouchableOpacity
                  onPress={() => setIntegratedOnly((v) => !v)}
                  style={[styles.quickChip, integratedOnly && styles.quickChipTeal]}
                >
                  <Text
                    style={[
                      styles.quickChipText,
                      integratedOnly && styles.quickChipTextTeal,
                    ]}
                  >
                    Integrated
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {/* Expandable Advanced Filters */}
            {showFilters ? (
              <View style={styles.filterPanel}>
                <Text style={styles.filterHeading}>Distance</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {DISTANCE_OPTIONS.map((opt) => {
                    const active = maxDistanceKm === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        onPress={() => setMaxDistanceKm(opt.value)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.filterHeading}>Bed Availability</Text>
                <View style={styles.chipsRow}>
                  {[
                    { label: 'Any Beds', val: 0 },
                    { label: '1+ Free Beds', val: 1 },
                    { label: '10+ Free Beds', val: 10 },
                  ].map((b) => {
                    const active = minBeds === b.val;
                    return (
                      <TouchableOpacity
                        key={b.label}
                        onPress={() => setMinBeds(b.val)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {b.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.filterHeading}>Hospital Facilities</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  <TouchableOpacity
                    onPress={() => setFacilityCode('')}
                    style={[styles.chip, !facilityCode && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, !facilityCode && styles.chipTextActive]}>
                      All Facilities
                    </Text>
                  </TouchableOpacity>
                  {DEFAULT_HOSPITAL_FACILITIES.map((f) => {
                    const active = facilityCode === f.code;
                    return (
                      <TouchableOpacity
                        key={f.code}
                        onPress={() => setFacilityCode(active ? '' : f.code)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.filterHeading}>Doctor Specialization</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsRow}
                >
                  {specializations.map((spec) => {
                    const active = specialization === spec;
                    return (
                      <TouchableOpacity
                        key={spec}
                        onPress={() => setSpecialization(spec)}
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                          {spec}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* Interactive Map when Map View selected */}
            {viewMode === 'map' && !loading && results.length > 0 ? (
              <HospitalMapCanvas
                hospitals={results}
                userCoordinates={
                  userLocation
                    ? { latitude: userLocation.latitude, longitude: userLocation.longitude }
                    : null
                }
                selectedHospitalId={selectedMapHospitalId}
                onSelectHospital={(h) => setSelectedMapHospitalId(h.id)}
                routePolyline={selectedRoute?.encodedPolyline || null}
                routeSummary={selectedRoute || null}
              />
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <HospitalCard
            hospital={item}
            onPress={() =>
              navigation.navigate('HospitalDetails', {
                hospitalId: item.id,
                userCoordinates: userLocation
                  ? { latitude: userLocation.latitude, longitude: userLocation.longitude }
                  : null,
              })
            }
            onBookOrSos={
              item.emergencyAvailable
                ? () =>
                    navigation.navigate('EmergencySos', {
                      preferredHospitalId: item.id,
                    })
                : undefined
            }
          />
        )}
        ListEmptyComponent={
          loading ? (
            <SkeletonLoader rows={3} />
          ) : (
            <EmptyState
              icon={<Building2 size={ICON_SIZES.lg} color={COLORS.primary} />}
              title="No matching hospitals found"
              message="Try clearing filters or entering a broader city or PIN code."
              actionTitle="Reset Filters"
              onAction={() => {
                setSearchQuery('');
                setCityOrPin('');
                setMaxDistanceKm(null);
                setEmergencyOnly(false);
                setOpenOnly(false);
                setMinBeds(0);
                setFacilityCode('');
                setSpecialization('All');
                setMedicalSystem('all');
                setIntegratedOnly(false);
              }}
            />
          )
        }
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    backgroundColor: COLORS.background,
    flexGrow: 1,
  },
  sosHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.dangerFill,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: RADIUS.full,
  },
  sosHeaderText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  locationCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    ...SHADOWS.subtle,
  },
  locationTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: SPACING.sm,
  },
  locationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  locationLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  gpsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  locationNotice: {
    fontSize: 12,
    color: COLORS.warningText,
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.sm,
    padding: 8,
    marginBottom: SPACING.sm,
  },
  manualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: SPACING.md,
  },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtnActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primaryFill,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: SPACING.md,
  },
  viewTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 3,
  },
  viewTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  viewTabActive: {
    backgroundColor: COLORS.navyPrimary,
  },
  viewTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  viewTabTextActive: {
    color: COLORS.textInverse,
  },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickChipDanger: {
    backgroundColor: COLORS.dangerBg,
    borderColor: COLORS.pinkBorder,
  },
  quickChipTeal: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.mintBorder,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  quickChipTextDanger: {
    color: COLORS.danger,
    fontWeight: '700',
  },
  quickChipTextTeal: {
    color: COLORS.secondaryDark,
    fontWeight: '700',
  },
  filterPanel: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  filterHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    marginTop: 6,
    marginBottom: 6,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceMuted,
  },
  chipActive: {
    backgroundColor: COLORS.primaryFill,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.textInverse,
  },
}));
