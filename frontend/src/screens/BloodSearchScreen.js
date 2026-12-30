import { isRemoteEnabled } from '../services/apiClient';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  Building2,
  Droplets,
  HeartHandshake,
  List,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react-native';
import AppHeader from '../components/common/AppHeader';
import Card from '../components/common/Card';
import ChipSelector from '../components/common/ChipSelector';
import CustomInput from '../components/common/CustomInput';
import EmptyState from '../components/common/EmptyState';
import PrimaryButton from '../components/common/PrimaryButton';
import SearchBar from '../components/common/SearchBar';
import SecondaryButton from '../components/common/SecondaryButton';
import StatusBadge from '../components/common/StatusBadge';
import HospitalMapCanvas from '../components/hospitals/HospitalMapCanvas';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import {
  BLOOD_COMPONENTS,
  BLOOD_GROUPS,
  BLOOD_URGENCY_LEVELS,
  bloodBankService,
} from '../services/bloodBankService';
import { locationService } from '../services/locationService';
import { openExternalMapDirections } from '../utils/mapUtils';
import { useRegisterOverlayBlocker } from '../utils/launcherVisibility';

const RADIUS_OPTIONS = [
  { label: '10 km', value: '10' },
  { label: '25 km', value: '25' },
  { label: '50 km', value: '50' },
  { label: 'All Area', value: '500' },
];

function statusLabelAndTone(status) {
  switch (status) {
    case 'ConfirmedAvailable':
      return { label: 'Confirmed Available', tone: 'success' };
    case 'RequiresConfirmation':
      return { label: 'Availability Requires Confirmation', tone: 'warning' };
    case 'Outdated':
      return { label: 'Inventory Information Outdated', tone: 'warning' };
    case 'Unavailable':
      return { label: 'Currently Unavailable', tone: 'danger' };
    default:
      return { label: status || 'Requires Confirmation', tone: 'warning' };
  }
}

export default function BloodSearchScreen({ navigation }) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const { session } = useAppData();
  const { profile } = useAppData();

  const [bloodGroup, setBloodGroup] = useState('All');
  const [component, setComponent] = useState('All');
  const [query, setQuery] = useState('');
  const [radiusKm, setRadiusKm] = useState('25');
  const [requiredUnits, setRequiredUnits] = useState('1');
  const [urgency, setUrgency] = useState('Urgent');
  const [userCoords, setUserCoords] = useState({ latitude: 39.8, longitude: -89.644 });
  const [locationLabel, setLocationLabel] = useState('Springfield Center (Tap Use GPS to update)');

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'map' | 'requests'
  const [selectedFacilityId, setSelectedFacilityId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [facilities, setFacilities] = useState([]);
  const [clinicalNotice, setClinicalNotice] = useState('');
  const [requests, setRequests] = useState([]);

  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [reqTargetBank, setReqTargetBank] = useState(null);
  const [reqPatientName, setReqPatientName] = useState(profile?.name || '');
  const [reqHospitalName, setReqHospitalName] = useState('Springfield General Hospital');
  const [reqPhone, setReqPhone] = useState(profile?.phone || '+1 (555) 234-9000');
  const [submittingReq, setSubmittingReq] = useState(false);

  useRegisterOverlayBlocker(requestModalVisible, 'blood_request_modal');

  const runSearch = useCallback(async (params) => {
    const [searchRes, reqList] = await Promise.all([
      bloodBankService.searchNearbyBlood({
        bloodGroup: params.bloodGroup === 'All' ? '' : params.bloodGroup,
        component: params.component,
        query: params.query,
        userCoordinates: params.userCoords,
        radiusKm: Number(params.radiusKm || 25),
        requiredUnits: Number(params.requiredUnits || 1),
      }),
      bloodBankService.listBloodRequests(),
    ]);
    return { searchRes, reqList };
  }, []);

  useEffect(() => {
    let active = true;
    runSearch({ bloodGroup, component, query, userCoords, radiusKm, requiredUnits })
      .then(({ searchRes, reqList }) => {
        if (!active) return;
        setFacilities(searchRes?.facilities || []);
        setClinicalNotice(searchRes?.clinicalNotice || '');
        setRequests(reqList || []);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bloodGroup, component, query, userCoords, radiusKm, requiredUnits, runSearch]);

  const handleManualSearch = async () => {
    setLoading(true);
    try {
      const { searchRes, reqList } = await runSearch({
        bloodGroup,
        component,
        query,
        userCoords,
        radiusKm,
        requiredUnits,
      });
      setFacilities(searchRes?.facilities || []);
      setClinicalNotice(searchRes?.clinicalNotice || '');
      setRequests(reqList || []);
    } finally {
      setLoading(false);
    }
  };

  const handleUseGps = async () => {
    const res = await locationService.getCurrentGpsLocation({ askPermission: true });
    if (res?.ok && res.location) {
      setUserCoords({
        latitude: res.location.latitude,
        longitude: res.location.longitude,
      });
      setLocationLabel(res.location.label || 'GPS Location Active');
    } else {
      Alert.alert(
        'Location Access',
        res?.error || 'Could not detect GPS location. Enter hospital or city manually.'
      );
    }
  };

  const openEnquiryModal = (facility = null) => {
    setReqTargetBank(facility);
    setReqPatientName(profile?.name || 'Patient');
    setReqHospitalName(facility?.name || 'Springfield General Hospital');
    setRequestModalVisible(true);
  };

  const handleSubmitRequest = async () => {
    if (!reqPatientName.trim() || !reqHospitalName.trim() || !reqPhone.trim()) {
      Alert.alert('Missing Details', 'Patient name, hospital name, and phone number are required.');
      return;
    }
    setSubmittingReq(true);
    try {
      await bloodBankService.submitBloodRequest({
        patientName: reqPatientName.trim(),
        bloodGroup: bloodGroup === 'All' ? 'O+' : bloodGroup,
        component: component === 'All' ? 'Whole Blood' : component,
        quantityUnits: Number(requiredUnits || 1),
        hospitalName: reqHospitalName.trim(),
        locationText: locationLabel,
        urgency,
        contactPhone: reqPhone.trim(),
        targetBloodBankId: reqTargetBank?.id || null,
      });
      const reqList = await bloodBankService.listBloodRequests();
      setRequests(reqList);
      setRequestModalVisible(false);
      setViewMode('requests');
      Alert.alert(
        'Blood Request Submitted',
        'Authorized blood banks have been notified and will confirm cross-match availability.'
      );
    } catch (err) {
      Alert.alert('Error', err?.message || 'Unable to submit blood request.');
    } finally {
      setSubmittingReq(false);
    }
  };

  const selectedMapFacility = facilities.find((f) => f.id === selectedFacilityId) || facilities[0] || null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <AppHeader
        overline="FIND BLOOD NEARBY"
        title="Blood Bank Availability"
        subtitle="Licensed hospitals & verified blood bank stock"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.portalStrip}>
          {session?.isDemo && !isRemoteEnabled() && <SecondaryButton
            title="Blood Bank Portal"
            size="sm"
            variant="soft"
            icon={<Building2 size={14} color={COLORS.primary} />}
            onPress={() => navigation.navigate('BloodBankPortal')}
            style={{ flex: 1 }}
          />}
          <SecondaryButton
            title="Donor Registry"
            size="sm"
            variant="outline"
            icon={<HeartHandshake size={14} color={COLORS.primary} />}
            onPress={() => navigation.navigate('DonorRegistration')}
            style={{ flex: 1 }}
          />
        </View>

        <Card style={styles.filterCard}>
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="City, area, hospital or blood bank name..."
            style={styles.mbSm}
          />

          <View style={styles.locationRow}>
            <View style={styles.locLabelWrap}>
              <MapPin size={15} color={COLORS.danger} />
              <Text style={TYPOGRAPHY.caption} numberOfLines={1}>
                {locationLabel}
              </Text>
            </View>
            <SecondaryButton title="Use GPS" size="sm" variant="soft" onPress={handleUseGps} />
          </View>

          <ChipSelector
            label="Blood Group"
            horizontal
            options={['All', ...BLOOD_GROUPS]}
            selectedValue={bloodGroup}
            onSelect={setBloodGroup}
          />

          <ChipSelector
            label="Blood Component"
            horizontal
            options={BLOOD_COMPONENTS}
            selectedValue={component}
            onSelect={setComponent}
          />

          <View style={styles.dualRow}>
            <View style={{ flex: 1 }}>
              <ChipSelector
                label="Search Radius"
                horizontal
                options={RADIUS_OPTIONS}
                selectedValue={radiusKm}
                onSelect={setRadiusKm}
              />
            </View>
          </View>

          <View style={styles.dualRow}>
            <View style={{ flex: 1 }}>
              <CustomInput
                label="Units Required"
                keyboardType="numeric"
                value={requiredUnits}
                onChangeText={setRequiredUnits}
                placeholder="1"
              />
            </View>
            <View style={{ flex: 1.4 }}>
              <ChipSelector
                label="Urgency Level"
                horizontal
                options={BLOOD_URGENCY_LEVELS}
                selectedValue={urgency}
                onSelect={setUrgency}
              />
            </View>
          </View>

          <View style={styles.dualRow}>
            <PrimaryButton
              title="Search Nearby Facilities"
              onPress={handleManualSearch}
              icon={<Droplets size={16} color={COLORS.textInverse} />}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Request Blood"
              variant="outlineDanger"
              onPress={() => openEnquiryModal(null)}
            />
          </View>
        </Card>

        {clinicalNotice ? (
          <View style={styles.noticeBox}>
            <AlertTriangle size={16} color={COLORS.warning} />
            <Text style={styles.noticeText}>{clinicalNotice}</Text>
          </View>
        ) : null}

        <View style={styles.viewTabs}>
          <TouchableOpacity
            style={[styles.viewTab, viewMode === 'list' && styles.viewTabActive]}
            onPress={() => setViewMode('list')}
          >
            <List size={15} color={viewMode === 'list' ? COLORS.primary : COLORS.textMuted} />
            <Text style={[styles.viewTabText, viewMode === 'list' && styles.viewTabTextActive]}>
              List ({facilities.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewTab, viewMode === 'map' && styles.viewTabActive]}
            onPress={() => setViewMode('map')}
          >
            <MapIcon size={15} color={viewMode === 'map' ? COLORS.primary : COLORS.textMuted} />
            <Text style={[styles.viewTabText, viewMode === 'map' && styles.viewTabTextActive]}>
              Map View
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewTab, viewMode === 'requests' && styles.viewTabActive]}
            onPress={() => setViewMode('requests')}
          >
            <ShieldCheck size={15} color={viewMode === 'requests' ? COLORS.primary : COLORS.textMuted} />
            <Text style={[styles.viewTabText, viewMode === 'requests' && styles.viewTabTextActive]}>
              Requests ({requests.length})
            </Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : viewMode === 'map' ? (
          <View style={{ gap: SPACING.md }}>
            <HospitalMapCanvas
              hospitals={facilities.map((f) => ({
                id: f.id,
                name: f.name,
                coordinates: f.coordinates,
              }))}
              userCoordinates={userCoords}
              selectedHospitalId={selectedFacilityId}
              onSelectHospital={(h) => setSelectedFacilityId(h.id)}
              height={250}
            />
            {selectedMapFacility ? (
              <Card>
                <Text style={TYPOGRAPHY.h3}>{selectedMapFacility.name}</Text>
                <Text style={TYPOGRAPHY.caption}>
                  {selectedMapFacility.address} ·{' '}
                  {selectedMapFacility.distanceKm != null
                    ? `${selectedMapFacility.distanceKm} km away`
                    : ''}
                </Text>
                <View style={styles.dualRow}>
                  <SecondaryButton
                    title="Directions"
                    size="sm"
                    icon={<Navigation size={14} color={COLORS.primary} />}
                    onPress={() =>
                      openExternalMapDirections(
                        selectedMapFacility.coordinates,
                        selectedMapFacility.name
                      )
                    }
                    style={{ flex: 1 }}
                  />
                  <PrimaryButton
                    title="Send Enquiry"
                    size="sm"
                    onPress={() => openEnquiryModal(selectedMapFacility)}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            ) : null}
          </View>
        ) : viewMode === 'requests' ? (
          requests.length === 0 ? (
            <EmptyState
              icon={<Droplets size={24} color={COLORS.danger} />}
              title="No Blood Requests Submitted"
              message="Submit an official blood request or facility enquiry to receive confirmation updates."
              actionTitle="Submit Blood Request"
              onAction={() => openEnquiryModal(null)}
            />
          ) : (
            requests.map((r) => (
              <Card key={r.id} style={styles.resultCard}>
                <View style={styles.cardHeader}>
                  <Text style={TYPOGRAPHY.overline}>
                    {r.requestCode} · {r.urgency}
                  </Text>
                  <StatusBadge label={r.status} showDot />
                </View>
                <Text style={TYPOGRAPHY.h3}>
                  {r.bloodGroup} · {r.component} ({r.quantityUnits} unit(s))
                </Text>
                <Text style={TYPOGRAPHY.body}>
                  Patient: {r.patientName} · Hospital: {r.hospitalName}
                </Text>
                {r.facilityResponseNote ? (
                  <Text style={[TYPOGRAPHY.caption, { color: COLORS.primary }]}>
                    Facility Note: {r.facilityResponseNote}
                  </Text>
                ) : null}
              </Card>
            ))
          )
        ) : facilities.length === 0 ? (
          <EmptyState
            icon={<Droplets size={24} color={COLORS.danger} />}
            title="No matching licensed facilities nearby"
            message="Expand the search radius, clear filters, or submit a blood request so regional blood banks can respond."
            actionTitle="Submit Blood Request"
            onAction={() => openEnquiryModal(null)}
          />
        ) : (
          facilities.map((fac) => {
            const badge = statusLabelAndTone(fac.primaryAvailabilityStatus);
            const items = fac.matchedInventory?.length ? fac.matchedInventory : fac.inventory || [];
            return (
              <Card key={fac.id} style={styles.resultCard}>
                <View style={styles.cardHeader}>
                  <StatusBadge
                    label={fac.verified ? 'Licensed & Verified' : fac.verificationStatus}
                    tone={fac.verified ? 'success' : 'warning'}
                    showDot
                  />
                  {fac.distanceKm != null ? (
                    <Text style={styles.distText}>{fac.distanceKm} km</Text>
                  ) : null}
                </View>

                <Text style={TYPOGRAPHY.h2}>{fac.name}</Text>
                <Text style={TYPOGRAPHY.body}>
                  {fac.address}, {fac.city}
                </Text>
                <Text style={TYPOGRAPHY.caption}>Hours: {fac.operatingHours}</Text>

                <View style={{ marginVertical: 6 }}>
                  <StatusBadge label={badge.label} tone={badge.tone} showDot />
                </View>

                <View style={styles.invList}>
                  {items.map((item) => {
                    const itemBadge = statusLabelAndTone(item.availabilityStatus);
                    const updatedStr = item.lastVerifiedAt
                      ? new Date(item.lastVerifiedAt).toLocaleString()
                      : 'Unknown';
                    return (
                      <View key={item.id} style={styles.invRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={TYPOGRAPHY.bodyMedium}>
                            {item.bloodGroup} · {item.component}
                          </Text>
                          <Text style={TYPOGRAPHY.caption}>Updated: {updatedStr}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end', gap: 4 }}>
                          <Text style={TYPOGRAPHY.h3}>{item.unitsAvailable} units</Text>
                          <StatusBadge label={itemBadge.label} tone={itemBadge.tone} />
                        </View>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.dualRow}>
                  <SecondaryButton
                    title="Call"
                    size="sm"
                    variant="outline"
                    icon={<Phone size={14} color={COLORS.primary} />}
                    onPress={() => Linking.openURL(`tel:${fac.phone}`)}
                  />
                  <SecondaryButton
                    title="Directions"
                    size="sm"
                    variant="soft"
                    icon={<Navigation size={14} color={COLORS.primary} />}
                    onPress={() => openExternalMapDirections(fac.coordinates, fac.name)}
                  />
                  <PrimaryButton
                    title="Enquire"
                    size="sm"
                    onPress={() => openEnquiryModal(fac)}
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      <Modal visible={requestModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard}>
            <Text style={TYPOGRAPHY.h2}>Request Blood Availability</Text>
            <Text style={TYPOGRAPHY.caption}>
              {reqTargetBank
                ? `Enquiry to: ${reqTargetBank.name}`
                : 'Broadcast to nearby verified blood banks'}
            </Text>
            <CustomInput
              label="Patient Name"
              required
              value={reqPatientName}
              onChangeText={setReqPatientName}
            />
            <CustomInput
              label="Admitting Hospital Name"
              required
              value={reqHospitalName}
              onChangeText={setReqHospitalName}
            />
            <CustomInput
              label="Contact Phone"
              required
              keyboardType="phone-pad"
              value={reqPhone}
              onChangeText={setReqPhone}
            />
            <View style={styles.dualRow}>
              <SecondaryButton
                title="Cancel"
                onPress={() => setRequestModalVisible(false)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                title="Submit Request"
                loading={submittingReq}
                onPress={handleSubmitRequest}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1 },
    scrollContent: { padding: SPACING.lg, paddingBottom: 40 },
    portalStrip: { flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md },
    filterCard: { marginBottom: SPACING.md },
    mbSm: { marginBottom: SPACING.sm },
    locationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.md,
      gap: 8,
    },
    locLabelWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
    dualRow: { flexDirection: 'row', gap: SPACING.sm, alignItems: 'center' },
    noticeBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.warningBg,
      borderWidth: 1,
      borderColor: COLORS.warningBorder,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      marginBottom: SPACING.md,
    },
    noticeText: { ...TYPOGRAPHY.caption, color: COLORS.warningText, flex: 1 },
    viewTabs: {
      flexDirection: 'row',
      backgroundColor: COLORS.surfaceMuted,
      borderRadius: RADIUS.md,
      padding: 4,
      marginBottom: SPACING.md,
    },
    viewTab: {
      flex: 1,
      flexDirection: 'row',
      gap: 5,
      paddingVertical: 10,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: RADIUS.sm,
    },
    viewTabActive: { backgroundColor: COLORS.surface },
    viewTabText: { ...TYPOGRAPHY.caption, fontWeight: '600' },
    viewTabTextActive: { color: COLORS.primary },
    resultCard: { marginBottom: SPACING.md, gap: 6 },
    cardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    distText: { ...TYPOGRAPHY.bodyMedium, color: COLORS.primary },
    invList: { gap: 8, marginVertical: 6 },
    invRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: COLORS.surfaceSubtle,
      padding: SPACING.sm,
      borderRadius: RADIUS.sm,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: COLORS.overlayNavy,
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    modalCard: { gap: SPACING.sm },
  })
);
