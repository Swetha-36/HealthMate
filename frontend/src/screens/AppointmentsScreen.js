import { useGuideHighlight } from '../hooks/useGuidedSections';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Building2,
  Calendar,
  ChevronDown,
  ChevronUp,
  Compass,
  Info,
  MapPin,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../constants/featureFlags';
import {
  CHILDCARE_AGE_BANDS,
  CHILDCARE_QUICK_TOPICS,
  PEDIATRIC_DOMAINS,
  PEDIATRIC_PROBLEMS,
  PEDIATRIC_SPECIALTIES,
} from '../constants/childcareData';
import { getDemoAppointmentPreset } from '../constants/demoData';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { appointmentService } from '../services/appointmentService';
import { telehealthChatService } from '../features/telehealth/telehealthChatService';
import { doctorService } from '../services/doctorService';
import { getBackendIntegrationStatus } from '../services/apiClient';
import { formatDisplayDate, toLocalDateString } from '../utils/dateUtils';
import { useRegisterOverlayBlocker } from '../utils/launcherVisibility';
import { SpotlightTarget, useSpotlightRegistry } from '../components/medmini/SpotlightRegistry';
import AppHeader from '../components/common/AppHeader';
import CareModeToggle from '../components/common/CareModeToggle';
import SmartSearchBar from '../components/appointments/SmartSearchBar';
import DoctorCard from '../components/appointments/DoctorCard';
import FilterSortModal from '../components/appointments/FilterSortModal';
import AppointmentCard from '../components/appointments/AppointmentCard';
import AppointmentDetailModal from '../components/appointments/AppointmentDetailModal';
import CalendarPicker from '../components/appointments/CalendarPicker';
import EmptyState from '../components/common/EmptyState';
import CustomInput from '../components/common/CustomInput';
import PrimaryButton from '../components/common/PrimaryButton';
import ConfirmationDialog from '../components/common/ConfirmationDialog';
import SkeletonLoader from '../components/common/SkeletonLoader';
import OpdQueueCard from '../features/opdQueue/OpdQueueCard';
import { opdQueueService } from '../features/opdQueue/opdQueueService';
import { medicalSystemsService } from '../features/medicalSystems/medicalSystemsService';
import {
  MEDICAL_SYSTEMS_CATALOG,
  getSystemMeta,
} from '../features/medicalSystems/medicalSystemsCatalog';
import SystemSelectorStrip from '../features/medicalSystems/components/SystemSelectorStrip';
import RoleSubChipsBar from '../features/medicalSystems/components/RoleSubChipsBar';
import CareFilterBar from '../features/medicalSystems/components/CareFilterBar';
import MedicalSystemsGuideModal from '../features/medicalSystems/components/MedicalSystemsGuideModal';
import GuidedCareMapperModal from '../features/medicalSystems/components/GuidedCareMapperModal';

const MY_APPT_TABS = [
  { key: 'Upcoming', label: 'Upcoming' },
  { key: 'Completed', label: 'Completed' },
  { key: 'Cancelled', label: 'Cancelled' },
];

const DEFAULT_FILTERS = {
  consultationType: 'All', // 'All' | 'In-Person' | 'Video'
  domainId: 'All',
  specialization: 'All',
  availability: 'Any',
  maxFee: null,
  minRating: null,
  sortBy: 'relevance',
};

export default function AppointmentsScreen({ route, navigation }) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const highlight = useGuideHighlight('Appointments');
  const {
    appointments,
    doctors: catalogDoctors,
    refreshAll,
    childcareEnabled,
    setChildcareMode,
    childAgeBand,
    setChildAgeBand,
  } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const listRef = React.useRef(null);
  const spotlightRegistry = useSpotlightRegistry();
  useEffect(() => {
    if (!spotlightRegistry) return undefined;
    spotlightRegistry.registerScrollContainer('Appointments', listRef.current);
    return () => spotlightRegistry.registerScrollContainer('Appointments', null);
  }, [spotlightRegistry]);

  const [activeSection, setActiveSection] = useState(
    route?.params?.initialSection || 'discover'
  ); // 'discover' | 'myAppointments'

  // --- Doctor Discovery State ---
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState('');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  const [doctorResults, setDoctorResults] = useState([]);
  const [loadingDoctors, setLoadingDoctors] = useState(true);
  const [searchError, setSearchError] = useState(null);
  const [suggestions, setSuggestions] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [filterMeta, setFilterMeta] = useState({
    specializations: [],
    locations: [],
    domains: [],
  });

  // --- Multi-System Medical Care State ---
  const [medicalSystemKey, setMedicalSystemKey] = useState('all');
  const [medicalRoleKey, setMedicalRoleKey] = useState('all');
  const [careFilters, setCareFilters] = useState({
    inPersonOnly: false,
    videoOnly: false,
    availableToday: false,
    nearestFirst: false,
    integratedOnly: false,
    language: 'Any',
    sort: 'relevance',
  });
  const [systemsCatalog, setSystemsCatalog] = useState(MEDICAL_SYSTEMS_CATALOG);
  const [emergencyAlert, setEmergencyAlert] = useState(null);
  const [nearestHospitals, setNearestHospitals] = useState([]);
  const [hospitalsExpanded, setHospitalsExpanded] = useState(false);
  const [showSystemsGuide, setShowSystemsGuide] = useState(false);
  const [showCareMapper, setShowCareMapper] = useState(false);

  // --- My Appointments State ---
  const [statusFilter, setStatusFilter] = useState('Upcoming');
  const [showCalendarFilter, setShowCalendarFilter] = useState(false);
  const [selectedFilterDate, setSelectedFilterDate] = useState(null);

  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [selectedAppt, setSelectedAppt] = useState(null);
  const requestedId = route?.params?.viewId;
  useEffect(()=>{
    if (!requestedId) return;
    const frame = requestAnimationFrame(()=>{
      const row = appointments.find(item=>item.id===requestedId);
      if (row) setSelectedAppt(row);
      navigation.setParams({viewId:undefined});
    });
    return ()=>cancelAnimationFrame(frame);
  },[navigation,requestedId,appointments]);
  const [cancelTargetAppt, setCancelTargetAppt] = useState(null);
  const [deleteApptId, setDeleteApptId] = useState(null);
  const [liveOpdQueue, setLiveOpdQueue] = useState(null);
  const [advancingOpd, setAdvancingOpd] = useState(false);
  const depthEnabled = isVisualDepthEnabled();

  useRegisterOverlayBlocker(formVisible, 'appointments_form_modal');

  const [form, setForm] = useState(() => ({
    consultationType: 'In-Person',
    ...getDemoAppointmentPreset(),
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const integrationStatus = getBackendIntegrationStatus();

  const openEditForm = useCallback((appt) => {
    setEditingId(appt.id);
    setForm({
      doctorName: appt.doctorName || '',
      specialty: appt.specialty || '',
      hospitalName: appt.hospitalName || '',
      consultationType: appt.consultationType || 'In-Person',
      date: appt.date || toLocalDateString(new Date()),
      time: appt.time || '10:00',
      reason: appt.reason || '',
      notes: appt.notes || '',
    });
    setErrors({});
    setSelectedAppt(null);
    setFormVisible(true);
  }, [setForm, setErrors]);

  useEffect(() => {
    if (
      route?.params?.childcareMode ||
      route?.params?.pediatricDomainId ||
      route?.params?.pediatricSpecialization ||
      route?.params?.pediatricProblemQuery
    ) {
      const targetDomain = route.params.pediatricDomainId;
      const targetSpec = route.params.pediatricSpecialization;
      const targetQuery = route.params.pediatricProblemQuery;
      const targetSection = route.params.initialSection || 'discover';
      const frame = requestAnimationFrame(() => {
        setChildcareMode(true);
        setActiveSection(targetSection);
        setFilters((prev) => ({
          ...prev,
          domainId: targetDomain || 'All',
          specialization: targetSpec || 'All',
        }));
        if (typeof targetQuery === 'string') {
          setSearchQuery(targetQuery);
        }
        navigation.setParams({
          initialSection: undefined,
          childcareMode: undefined,
          pediatricDomainId: undefined,
          pediatricSpecialization: undefined,
          pediatricProblemQuery: undefined,
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (
      route?.params?.medicalSystemKey ||
      route?.params?.medicalRoleKey
    ) {
      const targetSys = route.params.medicalSystemKey || 'all';
      const targetRole = route.params.medicalRoleKey || 'all';
      const targetSection = route.params.initialSection || 'discover';
      const frame = requestAnimationFrame(() => {
        setChildcareMode(false);
        setActiveSection(targetSection);
        setMedicalSystemKey(targetSys);
        setMedicalRoleKey(targetRole);
        navigation.setParams({
          initialSection: undefined,
          medicalSystemKey: undefined,
          medicalRoleKey: undefined,
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (route?.params?.initialSection) {
      const targetSection = route.params.initialSection;
      const frame = requestAnimationFrame(() => {
        setActiveSection(targetSection);
        navigation.setParams({ initialSection: undefined });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (route?.params?.openAdd) {
      const frame = requestAnimationFrame(() => {
        setActiveSection('discover');
        navigation.setParams({ openAdd: false });
      });
      return () => cancelAnimationFrame(frame);
    }
    if (route?.params?.editAppointmentId) {
      const target = appointments.find(
        (a) => a.id === route.params.editAppointmentId
      );
      if (target) {
        const frame = requestAnimationFrame(() => {
          setActiveSection('myAppointments');
          openEditForm(target);
          navigation.setParams({ editAppointmentId: null });
        });
        return () => cancelAnimationFrame(frame);
      }
    }
  }, [
    route?.params?.initialSection,
    route?.params?.openAdd,
    route?.params?.editAppointmentId,
    route?.params?.childcareMode,
    route?.params?.pediatricDomainId,
    route?.params?.pediatricSpecialization,
    route?.params?.pediatricProblemQuery,
    route?.params?.medicalSystemKey,
    route?.params?.medicalRoleKey,
    appointments,
    navigation,
    openEditForm,
    setChildcareMode,
  ]);

  // Load metadata & recent searches
  useEffect(() => {
    let active = true;
    async function loadMeta() {
      const [meta, recent] = await Promise.all([
        childcareEnabled
          ? doctorService.getPediatricFilterMetadata()
          : doctorService.getFilterMetadata(),
        doctorService.getRecentSearches(),
      ]);
      if (active) {
        setFilterMeta(meta);
        setRecentSearches(recent);
      }
    }
    loadMeta();
    return () => {
      active = false;
    };
  }, [catalogDoctors, childcareEnabled]);

  // Live autocomplete suggestions
  useEffect(() => {
    let active = true;
    async function loadSuggestions() {
      const list = childcareEnabled
        ? await doctorService.getPediatricSearchSuggestions(searchQuery)
        : await doctorService.getSearchSuggestions(searchQuery);
      if (active) setSuggestions(list);
    }
    loadSuggestions();
    return () => {
      active = false;
    };
  }, [searchQuery, childcareEnabled]);

  const upcomingInPersonAppt = useMemo(
    () =>
      (appointments || []).find(
        (a) => a.status === 'Upcoming' && a.consultationType !== 'Video'
      ) || null,
    [appointments]
  );

  useEffect(() => {
    let active = true;
    if (!upcomingInPersonAppt) return undefined;
    opdQueueService
      .getQueue(upcomingInPersonAppt)
      .then((q) => {
        if (active) setLiveOpdQueue(q);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [upcomingInPersonAppt]);

  const handleAdvanceOpd = async () => {
    if (!upcomingInPersonAppt) return;
    setAdvancingOpd(true);
    try {
      const next = await opdQueueService.advanceQueue(upcomingInPersonAppt);
      setLiveOpdQueue(next);
    } catch (err) {
      Alert.alert('OPD Queue', err.message || 'Unable to advance queue.');
    } finally {
      setAdvancingOpd(false);
    }
  };

  const handleSelectCareMode = (nextEnabled) => {
    setChildcareMode(nextEnabled);
    setFilters((prev) => ({ ...prev, domainId: 'All', specialization: 'All' }));
    setSearchQuery('');
  };

  // Load medical systems catalog (with live DB counts when remote is active)
  useEffect(() => {
    let active = true;
    medicalSystemsService
      .getSystems()
      .then((list) => {
        if (active && Array.isArray(list) && list.length) {
          setSystemsCatalog(list);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [catalogDoctors]);

  // Run doctor discovery search
  const runSearch = useCallback(async () => {
    setSearchError(null);
    try {
      if (childcareEnabled) {
        const list = await doctorService.searchPediatricDoctors({
          query: searchQuery,
          location: selectedLocation,
          ageBand: childAgeBand,
          domainId: filters.domainId,
          consultationType: filters.consultationType,
          specialization: filters.specialization,
          availability: filters.availability,
          maxFee: filters.maxFee,
          minRating: filters.minRating,
          sortBy: filters.sortBy,
        });
        setEmergencyAlert(null);
        setNearestHospitals([]);
        setDoctorResults(list);
      } else {
        const effectiveMode = careFilters.videoOnly
          ? 'video'
          : careFilters.inPersonOnly
            ? 'in_person'
            : filters.consultationType === 'Video'
              ? 'video'
              : filters.consultationType === 'In-Person'
                ? 'in_person'
                : 'all';
        const res = await medicalSystemsService.searchCareDirectory({
          q: searchQuery,
          system: medicalSystemKey,
          role: medicalRoleKey,
          consultationMode: effectiveMode,
          language: careFilters.language,
          availableToday: careFilters.availableToday || filters.availability === 'Today',
          integratedOnly: careFilters.integratedOnly,
          maxFeeInr: filters.maxFee,
          sort: careFilters.nearestFirst ? 'nearest' : careFilters.sort || filters.sortBy || 'relevance',
        });
        let docs = Array.isArray(res?.doctors) ? res.doctors : [];
        if (selectedLocation) {
          const locLow = selectedLocation.trim().toLowerCase();
          docs = docs.filter((d) =>
            `${d.city || ''} ${d.area || ''} ${d.hospitalName || ''} ${d.hospitalAddress || ''}`
              .toLowerCase()
              .includes(locLow)
          );
        }
        if (filters.minRating) {
          docs = docs.filter((d) => Number(d.rating || 0) >= Number(filters.minRating));
        }
        setEmergencyAlert(res?.emergencyAlert?.triggered ? res.emergencyAlert : null);
        setNearestHospitals(Array.isArray(res?.nearestHospitals) ? res.nearestHospitals : []);
        setDoctorResults(docs);
      }
    } catch (err) {
      setSearchError(err.message || 'Unable to search doctors right now.');
    } finally {
      setLoadingDoctors(false);
    }
  }, [
    searchQuery,
    selectedLocation,
    filters,
    childcareEnabled,
    childAgeBand,
    medicalSystemKey,
    medicalRoleKey,
    careFilters,
  ]);

  useEffect(() => {
    let active = true;
    const timer = Promise.resolve().then(() => {
      if (active) {
        return runSearch();
      }
      return undefined;
    });
    timer.catch(() => {
      if (active) setLoadingDoctors(false);
    });
    return () => {
      active = false;
    };
  }, [runSearch, appointments]);

  const handleCommitSearch = async (term) => {
    const clean = String(term || '').trim();
    if (clean) {
      const nextRecent = await doctorService.addRecentSearch(clean);
      setRecentSearches(nextRecent);
    }
  };

  const handleRemoveRecent = async (term) => {
    const next = await doctorService.removeRecentSearch(term);
    setRecentSearches(next);
  };

  const handleClearRecent = async () => {
    const next = await doctorService.clearRecentSearches();
    setRecentSearches(next);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedLocation('');
    setFilters(DEFAULT_FILTERS);
    setMedicalSystemKey('all');
    setMedicalRoleKey('all');
    setCareFilters({
      inPersonOnly: false,
      videoOnly: false,
      availableToday: false,
      nearestFirst: false,
      integratedOnly: false,
      language: 'Any',
      sort: 'relevance',
    });
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    const hasCareMode =
      !childcareEnabled && (careFilters.inPersonOnly || careFilters.videoOnly);
    if (filters.consultationType !== 'All' && !hasCareMode) count += 1;
    if (filters.domainId && filters.domainId !== 'All') count += 1;
    if (filters.specialization !== 'All') count += 1;
    if (filters.availability !== 'Any') count += 1;
    if (filters.maxFee) count += 1;
    if (filters.minRating) count += 1;
    const hasCareSort =
      !childcareEnabled && careFilters.sort && careFilters.sort !== 'relevance';
    if (filters.sortBy !== 'relevance' && !hasCareSort) count += 1;
    if (!childcareEnabled) {
      if (medicalSystemKey && medicalSystemKey !== 'all') count += 1;
      if (medicalRoleKey && medicalRoleKey !== 'all') count += 1;
      if (careFilters.inPersonOnly) count += 1;
      if (careFilters.videoOnly) count += 1;
      if (careFilters.availableToday) count += 1;
      if (careFilters.nearestFirst) count += 1;
      if (careFilters.integratedOnly) count += 1;
      if (careFilters.language && careFilters.language !== 'Any') count += 1;
      if (careFilters.sort && careFilters.sort !== 'relevance' && !careFilters.nearestFirst) {
        count += 1;
      }
    }
    return count;
  }, [filters, childcareEnabled, medicalSystemKey, medicalRoleKey, careFilters]);

  const activePediatricSpecialties = useMemo(() => {
    if (!filters.domainId || filters.domainId === 'All') {
      return PEDIATRIC_SPECIALTIES;
    }
    return PEDIATRIC_SPECIALTIES.filter((s) => s.domainId === filters.domainId);
  }, [filters.domainId]);

  const selectedPediatricMeta = useMemo(() => {
    if (!childcareEnabled || filters.specialization === 'All') return null;
    return PEDIATRIC_SPECIALTIES.find((s) => s.specialization === filters.specialization) || null;
  }, [childcareEnabled, filters.specialization]);

  // --- My Appointments Logic ---
  const upcomingCount = useMemo(
    () => appointments.filter((a) => a.status === 'Upcoming').length,
    [appointments]
  );

  const markedDates = useMemo(
    () => appointments.map((a) => a.date).filter(Boolean),
    [appointments]
  );

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (a.status !== statusFilter) return false;
      if (selectedFilterDate && a.date !== selectedFilterDate) return false;
      return true;
    });
  }, [appointments, statusFilter, selectedFilterDate]);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: null }));
  };

  const resetForm = () => {
    setEditingId(null);
    setForm({
      consultationType: 'In-Person',
      ...getDemoAppointmentPreset(),
    });
    setErrors({});
  };

  const handleSaveManual = async () => {
    setSaving(true);
    try {
      if (editingId) {
        await appointmentService.updateAppointment(editingId, form);
      } else {
        await appointmentService.addAppointment(form);
      }
      await refreshAll();
      setFormVisible(false);
      resetForm();
    } catch (err) {
      if (err.validationErrors) {
        setErrors(err.validationErrors);
      } else {
        Alert.alert('Error', err.message || 'Unable to save appointment.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await appointmentService.updateAppointmentStatus(id, status);
      setSelectedAppt(null);
      await refreshAll();
    } catch (err) {
      Alert.alert('Error', err.message || 'Unable to update status.');
    }
  };

  const handleConfirmCancelAppointment = async () => {
    if (!cancelTargetAppt) return;
    try {
      await appointmentService.cancelAppointment(cancelTargetAppt.id);
      setCancelTargetAppt(null);
      setSelectedAppt(null);
      await refreshAll();
    } catch (err) {
      setCancelTargetAppt(null);
      Alert.alert('Cancellation Policy', err.message || 'Unable to cancel appointment.');
    }
  };

  const handleReschedule = (appt) => {
    const policy = appointmentService.canModifyByPolicy(appt);
    if (!policy.allowed) {
      Alert.alert('Booking Policy', policy.reason);
      return;
    }
    setSelectedAppt(null);
    if (appt.doctorId) {
      navigation.navigate('BookAppointment', {
        doctorId: appt.doctorId,
        rescheduleAppointmentId: appt.id,
      });
    } else {
      openEditForm(appt);
    }
  };

  const handleJoinVideo = (appt) => {
    setSelectedAppt(null);
    navigation.navigate('VideoConsultation', {
      appointmentId: appt.id,
      role: 'patient',
    });
  };

  const handleOpenChat = (appt) => {
    setSelectedAppt(null);
    navigation.navigate('ConsultationChat', {
      appointmentId: appt.id,
      role: 'patient',
    });
  };

  const [unreadChatMap, setUnreadChatMap] = React.useState({});
  React.useEffect(() => {
    let active = true;
    telehealthChatService
      .getUnreadSummary({ viewerRole: 'patient' })
      .then((res) => {
        if (active) setUnreadChatMap(res?.byAppointment || {});
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [appointments]);

  const handleConfirmDelete = async () => {
    if (!deleteApptId) return;
    await appointmentService.deleteAppointment(deleteApptId);
    setDeleteApptId(null);
    setSelectedAppt(null);
    await refreshAll();
  };

  const renderNearestHospitalsStrip = () => {
    if (childcareEnabled || nearestHospitals.length === 0) return null;
    return (
      <View style={styles.nearestHospWrap}>
        <View style={styles.nearestHospHead}>
          <Text style={styles.nearestHospTitle}>
            Nearest Hospitals &amp; Clinics ({nearestHospitals.length})
          </Text>
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('NearbyHospitals', {
                medicalSystem: medicalSystemKey,
              })
            }
            accessibilityRole="button"
            style={styles.nearestHospLinkBtn}
          >
            <Text style={styles.nearestHospLink}>See all ›</Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.nearestHospScroll}
        >
          {nearestHospitals.slice(0, 6).map((hosp) => (
            <TouchableOpacity
              key={hosp.id}
              onPress={() =>
                navigation.navigate('HospitalDetails', { hospitalId: hosp.id })
              }
              accessibilityRole="button"
              style={styles.nearestHospCard}
            >
              <View style={styles.nearestHospTop}>
                <Text style={styles.nearestHospName} numberOfLines={2}>
                  {hosp.name}
                </Text>
                {typeof hosp.distanceKm === 'number' ? (
                  <View style={styles.nearestDistPill}>
                    <MapPin size={10} color={COLORS.infoText} />
                    <Text style={styles.nearestDistText}>{hosp.distanceKm} km</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.nearestFacilityType} numberOfLines={1}>
                {hosp.facilityType || (hosp.emergencyAvailable ? '24/7 Emergency Hospital' : 'Clinic / Hospital')}
              </Text>
              <View style={styles.nearestSysRow}>
                {(hosp.supportedSystems || ['allopathy']).slice(0, 3).map((sk) => (
                  <View key={sk} style={styles.nearestSysPill}>
                    <Text style={styles.nearestSysText}>
                      {getSystemMeta(sk).shortLabel}
                    </Text>
                  </View>
                ))}
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    );
  };

  const renderDiscoverHeader = () => (
    <View style={styles.discoverHeader}>
      {/* Row 2: Immediate Smart Doctor Search Bar */}
      <SpotlightTarget id="appointments.search">
        <SmartSearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          onSubmitSearch={handleCommitSearch}
          suggestions={suggestions}
          recentSearches={recentSearches}
          onSelectSuggestion={handleCommitSearch}
          onRemoveRecent={handleRemoveRecent}
          onClearRecent={handleClearRecent}
          selectedLocation={selectedLocation}
          availableLocations={filterMeta.locations}
          onSelectLocation={setSelectedLocation}
          activeFilterCount={activeFilterCount}
          onOpenFilters={() => setFilterModalVisible(true)}
          quickTopics={childcareEnabled ? CHILDCARE_QUICK_TOPICS : undefined}
          placeholder={
            childcareEnabled
              ? 'Child problem, pediatric field, doctor, or hospital...'
              : 'Symptom (panchakarma, root canal, slip disc), system, or doctor...'
          }
        />
      </SpotlightTarget>

      {/* Row 3–5: Unified Multi-System Controls (no redundant card wrapper or mode selector) */}
      {!childcareEnabled ? (
        <View style={styles.msCompactBlock}>
          <View style={styles.msHelperRow}>
            <TouchableOpacity
              onPress={() => setShowSystemsGuide(true)}
              accessibilityRole="button"
              style={styles.msTextPill}
            >
              <Compass size={13} color={COLORS.primary} />
              <Text style={styles.msTextPillLabel}>Compare Systems</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setShowCareMapper(true)}
              accessibilityRole="button"
              style={styles.msTextPillNavy}
            >
              <Sparkles size={13} color={COLORS.tealOnDark} />
              <Text style={styles.msTextPillNavyLabel}>Help Me Choose</Text>
            </TouchableOpacity>
          </View>

          <SpotlightTarget id="appointments.systems">
            <SystemSelectorStrip
              systems={systemsCatalog}
              selectedSystem={medicalSystemKey}
              onSelect={(sysKey) => {
                setMedicalSystemKey(sysKey);
                setMedicalRoleKey('all');
              }}
            />
          </SpotlightTarget>

          <RoleSubChipsBar
            systemKey={medicalSystemKey}
            selectedRole={medicalRoleKey}
            onSelectRole={setMedicalRoleKey}
            rolesOverride={
              systemsCatalog.find((s) => s.key === medicalSystemKey)?.roles || null
            }
          />

          <CareFilterBar
            filters={careFilters}
            onChange={(patch) => {
              setCareFilters((prev) => ({ ...prev, ...patch }));
              if (patch.videoOnly === true) {
                setFilters((f) => ({ ...f, consultationType: 'Video' }));
              } else if (patch.inPersonOnly === true) {
                setFilters((f) => ({ ...f, consultationType: 'In-Person' }));
              } else if (patch.videoOnly === false || patch.inPersonOnly === false) {
                setFilters((f) => ({ ...f, consultationType: 'All' }));
              }
            }}
            onReset={handleResetFilters}
          />
        </View>
      ) : null}

      {/* Pediatric Specialties & Age Filter Panel in Childcare Mode */}
      {childcareEnabled ? (
        <View style={[styles.modeSelectorCard, depthEnabled && LAYER_STYLES.card]}>
          <View style={styles.pedHeaderRow}>
            <Text style={styles.modePrompt}>Child Age & Pediatric Fields (0–14y)</Text>
            <View style={styles.pedQuickLinks}>
              <TouchableOpacity
                onPress={() => navigation.navigate('ChildcareVaccines')}
                style={styles.pedQuickLinkPill}
              >
                <Text style={styles.pedQuickLinkText}>0–3y Vaccines</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('ChildcareMeds')}
                style={styles.pedQuickLinkPill}
              >
                <Text style={styles.pedQuickLinkText}>OTC Meds</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pedChipsRow}
          >
            {CHILDCARE_AGE_BANDS.map((band) => {
              const active = childAgeBand === band.key;
              return (
                <TouchableOpacity
                  key={band.key}
                  onPress={() => setChildAgeBand(band.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.pedChip, active && styles.pedChipActive]}
                >
                  <Text style={[styles.pedChipText, active && styles.pedChipTextActive]}>
                    {band.shortLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={[styles.modePrompt, styles.pedSectionSpacing]}>
            Pediatric Domains ({PEDIATRIC_DOMAINS.length}) & Specialties ({PEDIATRIC_SPECIALTIES.length})
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pedChipsRow}
          >
            <TouchableOpacity
              onPress={() =>
                setFilters((f) => ({ ...f, domainId: 'All', specialization: 'All' }))
              }
              accessibilityRole="button"
              accessibilityState={{ selected: filters.domainId === 'All' }}
              style={[
                styles.pedDomainChip,
                filters.domainId === 'All' && styles.pedDomainChipActive,
              ]}
            >
              <Text
                style={[
                  styles.pedDomainChipText,
                  filters.domainId === 'All' && styles.pedDomainChipTextActive,
                ]}
              >
                All Domains
              </Text>
            </TouchableOpacity>
            {PEDIATRIC_DOMAINS.map((dom) => {
              const active = filters.domainId === dom.id;
              return (
                <TouchableOpacity
                  key={dom.id}
                  onPress={() =>
                    setFilters((f) => ({
                      ...f,
                      domainId: active ? 'All' : dom.id,
                      specialization: 'All',
                    }))
                  }
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.pedDomainChip, active && styles.pedDomainChipActive]}
                >
                  <Text
                    style={[
                      styles.pedDomainChipText,
                      active && styles.pedDomainChipTextActive,
                    ]}
                  >
                    {dom.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.pedChipsRow, styles.pedSubChipsSpacing]}
          >
            <TouchableOpacity
              onPress={() => setFilters((f) => ({ ...f, specialization: 'All' }))}
              style={[
                styles.pedSpecChip,
                filters.specialization === 'All' && styles.pedSpecChipActive,
              ]}
            >
              <Text
                style={[
                  styles.pedSpecChipText,
                  filters.specialization === 'All' && styles.pedSpecChipTextActive,
                ]}
              >
                {filters.domainId === 'All'
                  ? 'All Fields'
                  : `All in Domain (${activePediatricSpecialties.length})`}
              </Text>
            </TouchableOpacity>
            {activePediatricSpecialties.map((spec) => {
              const active = filters.specialization === spec.specialization;
              return (
                <TouchableOpacity
                  key={spec.id}
                  onPress={() =>
                    setFilters((f) => ({
                      ...f,
                      domainId: active ? f.domainId : spec.domainId,
                      specialization: active ? 'All' : spec.specialization,
                    }))
                  }
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.pedSpecChip, active && styles.pedSpecChipActive]}
                >
                  <Text
                    style={[
                      styles.pedSpecChipText,
                      active && styles.pedSpecChipTextActive,
                    ]}
                  >
                    {spec.specialization}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {selectedPediatricMeta ? (
            <View style={styles.pedScopeBanner}>
              <Text style={styles.pedScopeFocus}>{selectedPediatricMeta.clinicalFocus}</Text>
              {selectedPediatricMeta.subTags?.length ? (
                <Text style={styles.pedScopeTags} numberOfLines={1}>
                  Symptoms & tags: {selectedPediatricMeta.subTags.slice(0, 5).join(' • ')}
                </Text>
              ) : null}
            </View>
          ) : null}

          <Text style={[styles.modePrompt, styles.pedSectionSpacing]}>
            Navigate by Child Problem
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pedChipsRow}
          >
            {PEDIATRIC_PROBLEMS.map((prob) => {
              const active = filters.specialization === prob.specialization;
              const matchedSpec = PEDIATRIC_SPECIALTIES.find(
                (s) => s.specialization === prob.specialization
              );
              return (
                <TouchableOpacity
                  key={prob.id}
                  onPress={() =>
                    setFilters((f) => ({
                      ...f,
                      domainId: active ? 'All' : (matchedSpec?.domainId || 'All'),
                      specialization: active ? 'All' : prob.specialization,
                    }))
                  }
                  style={[styles.pedChip, active && styles.pedChipActive]}
                >
                  <Text style={[styles.pedChipText, active && styles.pedChipTextActive]}>
                    {prob.title}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Vital Pink Emergency Red-Flag Routing Card */}
      {!childcareEnabled && emergencyAlert?.triggered ? (
        <View style={styles.emergencyInterceptCard}>
          <View style={styles.emergencyInterceptHead}>
            <ShieldAlert size={18} color={COLORS.dangerText} />
            <Text style={styles.emergencyInterceptTitle}>
              Emergency Red-Flag Detected
            </Text>
          </View>
          <Text style={styles.emergencyInterceptBody}>
            {emergencyAlert.message}
          </Text>
          <PrimaryButton
            title="Open Emergency SOS (24/7 Allopathy ER)"
            danger
            size="sm"
            icon={<ShieldAlert size={15} color={COLORS.textInverse} />}
            onPress={() => navigation.navigate('EmergencySos')}
          />
        </View>
      ) : null}

      {/* Row 6: Results Count, Expandable Nearest Hospitals Pill & Single Reset */}
      <View style={styles.resultsBar}>
        <Text style={styles.resultsCount}>
          {loadingDoctors
            ? 'Searching doctors...'
            : `${doctorResults.length} ${doctorResults.length === 1 ? 'doctor' : 'doctors'} available`}
        </Text>
        <View style={styles.sortActions}>
          {!childcareEnabled && nearestHospitals.length > 0 ? (
            <TouchableOpacity
              onPress={() => setHospitalsExpanded((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: hospitalsExpanded }}
              style={styles.hospTogglePill}
            >
              <Building2 size={13} color={COLORS.primary} />
              <Text style={styles.hospToggleText}>
                Hospitals ({nearestHospitals.length})
              </Text>
              {hospitalsExpanded ? (
                <ChevronUp size={13} color={COLORS.primary} />
              ) : (
                <ChevronDown size={13} color={COLORS.primary} />
              )}
            </TouchableOpacity>
          ) : null}
          {searchQuery || selectedLocation || activeFilterCount > 0 ? (
            <TouchableOpacity
              onPress={handleResetFilters}
              accessibilityRole="button"
              style={styles.resetBtn}
            >
              <Text style={styles.resetText}>Reset</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {hospitalsExpanded ? renderNearestHospitalsStrip() : null}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        surface="visits"
        title={childcareEnabled ? 'Childcare Doctors' : 'Appointments'}
        subtitle={
          childcareEnabled
            ? 'Pediatric specialists & child problems (0–14 years)'
            : 'Find care and manage visits'
        }
        rightAction={
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('NearbyHospitals', { childcareMode: childcareEnabled })
            }
            style={styles.doctorPortalBtn}
            accessibilityRole="button"
            accessibilityLabel="Browse Nearby Hospitals"
          >
            <Building2 size={15} color={COLORS.primary} />
            <Text style={styles.doctorPortalText}>
              {childcareEnabled ? 'Child Hospitals' : 'Hospitals'}
            </Text>
          </TouchableOpacity>
        }
      />

      <View style={[styles.container, isWide && styles.containerWide]}>
        <View style={styles.careToggleBar}>
          <CareModeToggle
            childcareEnabled={childcareEnabled}
            onSelectMode={handleSelectCareMode}
          />
        </View>

        {/* Primary Hub Switcher: Discover Doctors | My Appointments */}
        <View style={styles.hubTabsWrap}>
          <TouchableOpacity
            onPress={() => setActiveSection('discover')}
            style={[
              styles.hubTab,
              activeSection === 'discover' && styles.hubTabActive,
              activeSection === 'discover' && depthEnabled && LAYER_STYLES.btnStructural,
              highlight(0, false, 'discover'),
            ]}
          >
            <Search
              size={15}
              color={
                activeSection === 'discover'
                  ? COLORS.textInverse
                  : COLORS.textSecondary
              }
            />
            <Text
              style={[
                styles.hubTabText,
                activeSection === 'discover' && styles.hubTabTextActive,
              ]}
            >
              Find Doctors
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setActiveSection('myAppointments')}
            style={[
              styles.hubTab,
              activeSection === 'myAppointments' && styles.hubTabActive,
              activeSection === 'myAppointments' && depthEnabled && LAYER_STYLES.btnStructural,
              highlight(0, false, 'myAppointments'),
            ]}
          >
            <Calendar
              size={15}
              color={
                activeSection === 'myAppointments'
                  ? COLORS.textInverse
                  : COLORS.textSecondary
              }
            />
            <Text
              style={[
                styles.hubTabText,
                activeSection === 'myAppointments' && styles.hubTabTextActive,
              ]}
            >
              My visits ({upcomingCount})
            </Text>
          </TouchableOpacity>
        </View>

        {activeSection === 'discover' ? (
          <FlatList
            ref={listRef}
            key={isWide ? 'doctors_grid' : 'doctors_list'}
            data={loadingDoctors ? [] : doctorResults}
            numColumns={isWide ? 2 : 1}
            keyExtractor={(item) => item.id}
            columnWrapperStyle={isWide ? styles.gridRow : undefined}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={32}
            onScroll={(e) =>
              spotlightRegistry?.reportScrollOffset('Appointments', e.nativeEvent.contentOffset.y)
            }
            ListHeaderComponent={renderDiscoverHeader()}
            renderItem={({ item, index }) => {
              const card = (
                <DoctorCard
                  doctor={item}
                  preferredConsultationType={filters.consultationType}
                  onViewProfile={() =>
                    navigation.navigate('DoctorProfile', {
                      doctorId: item.id,
                      preferredConsultationType: filters.consultationType,
                    })
                  }
                  onBookAppointment={() =>
                    navigation.navigate('BookAppointment', {
                      doctorId: item.id,
                      preferredConsultationType:
                        filters.consultationType === 'All'
                          ? item.consultationTypes?.[0] || 'In-Person'
                          : filters.consultationType,
                    })
                  }
                  style={isWide ? styles.gridCard : undefined}
                />
              );
              if (index === 0) {
                return (
                  <SpotlightTarget id="appointments.results" style={isWide ? styles.gridCard : undefined}>
                    {card}
                  </SpotlightTarget>
                );
              }
              return card;
            }}
            ListEmptyComponent={
              loadingDoctors ? (
                <SkeletonLoader rows={3} />
              ) : searchError ? (
                <EmptyState
                  icon={<Info size={ICON_SIZES.lg} color={COLORS.danger} />}
                  title="Search Error"
                  message={searchError}
                  actionTitle="Retry"
                  onAction={runSearch}
                />
              ) : (
                <EmptyState
                  icon={<Search size={ICON_SIZES.lg} color={COLORS.primary} />}
                  title="No matching doctors found"
                  message="Try clearing some filters or searching by specialty, symptom, or area."
                  actionTitle="Reset Filters"
                  onAction={handleResetFilters}
                />
              )
            }
            ListFooterComponent={
              <>
                {!hospitalsExpanded ? renderNearestHospitalsStrip() : null}
                {!integrationStatus.backendApiConfigured ? (
                  <View style={styles.demoNotice}>
                    <Info size={14} color={COLORS.textMuted} />
                    <Text style={styles.demoNoticeText}>
                      Local catalog mode active: displaying seeded clinician records from device storage. Connect REST API &amp; WebRTC provider in apiClient.js for live production data.
                    </Text>
                  </View>
                ) : null}
              </>
            }
          />
        ) : (
          <View style={styles.myApptWrap}>
            <View style={styles.topControls}>
              <View style={styles.segmentRow}>
                <View style={styles.segmentWrap}>
                  {MY_APPT_TABS.map((tab) => {
                    const active = tab.key === statusFilter;
                    return (
                      <TouchableOpacity
                        key={tab.key}
                        onPress={() => setStatusFilter(tab.key)}
                        style={[
                          styles.segmentBtn,
                          active && styles.segmentBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.segmentText,
                            active && styles.segmentTextActive,
                          ]}
                        >
                          {tab.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  onPress={() => setShowCalendarFilter((v) => !v)}
                  style={[
                    styles.calToggleBtn,
                    showCalendarFilter && styles.calToggleBtnActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Toggle calendar filter"
                >
                  <Calendar
                    size={ICON_SIZES.sm + 2}
                    color={
                      showCalendarFilter ? COLORS.textInverse : COLORS.primary
                    }
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    resetForm();
                    setFormVisible(true);
                  }}
                  style={styles.manualAddBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Log external visit manually"
                >
                  <Plus size={ICON_SIZES.sm + 1} color={COLORS.primary} />
                </TouchableOpacity>
              </View>

              {showCalendarFilter ? (
                <CalendarPicker
                  selectedDate={selectedFilterDate}
                  markedDates={markedDates}
                  onSelectDate={(d) =>
                    setSelectedFilterDate((prev) => (prev === d ? null : d))
                  }
                  style={styles.calendarCard}
                />
              ) : null}

              {selectedFilterDate ? (
                <View style={styles.dateFilterBar}>
                  <Text style={styles.dateFilterText}>
                    Filtered by {formatDisplayDate(selectedFilterDate)}
                  </Text>
                  <TouchableOpacity onPress={() => setSelectedFilterDate(null)}>
                    <Text style={styles.clearFilterText}>Clear</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>

            <FlatList
              data={filteredAppointments}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              ListHeaderComponent={
                statusFilter === 'Upcoming' && upcomingInPersonAppt && liveOpdQueue ? (
                  <OpdQueueCard
                    queue={liveOpdQueue}
                    advancing={advancingOpd}
                    onAdvance={handleAdvanceOpd}
                  />
                ) : null
              }
              renderItem={({ item }) => (
                <AppointmentCard
                  appointment={item}
                  onPress={() => setSelectedAppt(item)}
                  onJoinVideo={handleJoinVideo}
                  onOpenChat={handleOpenChat}
                  onAddCompanion={(appt) =>
                    navigation.navigate('HomeHealthcare', {
                      initialTab: 'find',
                      initialCategory: 'hospital_companion',
                      linkedAppointmentId: appt.id,
                      hospitalName: appt.hospitalName || '',
                      scheduledDate: appt.date,
                      startTime: appt.time,
                    })
                  }
                  unreadCount={unreadChatMap[item.id] || 0}
                  onReschedule={handleReschedule}
                  onCancel={(appt) => setCancelTargetAppt(appt)}
                />
              )}
              ListEmptyComponent={
                <EmptyState
                  icon={<Calendar size={ICON_SIZES.lg} color={COLORS.primary} />}
                  title={`No ${statusFilter.toLowerCase()} appointments`}
                  message={
                    selectedFilterDate
                      ? 'No appointments scheduled on the selected calendar date.'
                      : statusFilter === 'Upcoming'
                        ? 'Search for a doctor to book an In-Person or Video Consultation.'
                        : `Your ${statusFilter.toLowerCase()} consultations will appear here.`
                  }
                  actionTitle={
                    statusFilter === 'Upcoming' ? 'Find a Doctor' : undefined
                  }
                  onAction={
                    statusFilter === 'Upcoming'
                      ? () => setActiveSection('discover')
                      : undefined
                  }
                />
              }
            />
          </View>
        )}
      </View>

      {/* Filter & Sort Modal */}
      <FilterSortModal
        visible={filterModalVisible}
        filters={filters}
        specializations={filterMeta.specializations}
        domains={filterMeta.domains}
        onClose={() => setFilterModalVisible(false)}
        onApply={(nextFilters) => setFilters(nextFilters)}
        onReset={handleResetFilters}
      />

      {/* Multi-System Guide & Guided Care Mapper Modals */}
      <MedicalSystemsGuideModal
        visible={showSystemsGuide}
        systems={systemsCatalog}
        onClose={() => setShowSystemsGuide(false)}
        onSelectSystem={(sysKey) => {
          setChildcareMode(false);
          setMedicalSystemKey(sysKey);
          setMedicalRoleKey('all');
        }}
        onSelectRole={(sysKey, roleKey) => {
          setChildcareMode(false);
          setMedicalSystemKey(sysKey);
          setMedicalRoleKey(roleKey);
        }}
        onViewHospitals={(sysKey) =>
          navigation.navigate('NearbyHospitals', { medicalSystem: sysKey })
        }
      />

      <GuidedCareMapperModal
        visible={showCareMapper}
        onClose={() => setShowCareMapper(false)}
        onSelectRecommendation={(sysKey, roleKey) => {
          setChildcareMode(false);
          setMedicalSystemKey(sysKey);
          setMedicalRoleKey(roleKey);
        }}
        onOpenEmergencySos={() => navigation.navigate('EmergencySos')}
      />

      {/* Manual External Visit Add / Edit Modal */}
      <Modal
        visible={formVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setFormVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={TYPOGRAPHY.h2}>
                {editingId ? 'Edit Visit Record' : 'Log External Visit'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {!editingId ? (
                  <TouchableOpacity
                    onPress={() => {
                      setForm(getDemoAppointmentPreset());
                      setErrors({});
                    }}
                    style={styles.demoFillBtn}
                  >
                    <Sparkles size={14} color={COLORS.primary} />
                    <Text style={styles.demoFillText}>Fill Demo</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => {
                    setFormVisible(false);
                    resetForm();
                  }}
                  style={styles.closeBtn}
                >
                  <X size={ICON_SIZES.md} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <CustomInput
                label="Doctor Name"
                required
                value={form.doctorName}
                onChangeText={(v) => updateField('doctorName', v)}
                placeholder="e.g. Dr. Helena Carter"
                error={errors.doctorName}
              />

              <CustomInput
                label="Specialty (Optional)"
                value={form.specialty}
                onChangeText={(v) => updateField('specialty', v)}
                placeholder="e.g. Cardiology, Internal Medicine"
              />

              <CustomInput
                label="Hospital / Clinic Name"
                required
                value={form.hospitalName}
                onChangeText={(v) => updateField('hospitalName', v)}
                placeholder="e.g. St. Jude Medical Center"
                error={errors.hospitalName}
              />

              <Text style={styles.calPickLabel}>Select Date from Calendar</Text>
              <CalendarPicker
                selectedDate={form.date}
                markedDates={markedDates}
                onSelectDate={(d) => updateField('date', d)}
                style={styles.modalCalendar}
              />

              <View style={styles.twoCol}>
                <CustomInput
                  label="Date (YYYY-MM-DD)"
                  required
                  value={form.date}
                  onChangeText={(v) => updateField('date', v)}
                  placeholder="YYYY-MM-DD"
                  error={errors.date}
                  style={styles.colInput}
                />
                <CustomInput
                  label="Time (24h HH:mm)"
                  required
                  value={form.time}
                  onChangeText={(v) => updateField('time', v)}
                  placeholder="HH:mm"
                  error={errors.time}
                  style={styles.colInput}
                />
              </View>

              <CustomInput
                label="Visit Reason"
                required
                value={form.reason}
                onChangeText={(v) => updateField('reason', v)}
                placeholder="e.g. Quarterly HbA1c & blood pressure check"
                error={errors.reason}
              />

              <CustomInput
                label="Notes (Optional)"
                value={form.notes}
                onChangeText={(v) => updateField('notes', v)}
                placeholder="Documents to bring or preparation instructions"
                multiline
              />

              <PrimaryButton
                title={editingId ? 'Update Appointment' : 'Save Visit'}
                onPress={handleSaveManual}
                loading={saving}
              />
            </ScrollView>
          </View>
        </View>
      </Modal>

      <AppointmentDetailModal
        visible={Boolean(selectedAppt)}
        appointment={selectedAppt}
        onClose={() => setSelectedAppt(null)}
        onEdit={selectedAppt && !selectedAppt.doctorId ? () => openEditForm(selectedAppt) : null}
        onReschedule={
          selectedAppt ? () => handleReschedule(selectedAppt) : null
        }
        onJoinVideo={
          selectedAppt ? () => handleJoinVideo(selectedAppt) : null
        }
        onOpenChat={
          selectedAppt ? () => handleOpenChat(selectedAppt) : null
        }
        onMarkCompleted={() =>
          handleStatusChange(selectedAppt.id, 'Completed')
        }
        onMarkCancelled={() => setCancelTargetAppt(selectedAppt)}
        onDelete={() => setDeleteApptId(selectedAppt.id)}
      />

      <ConfirmationDialog
        visible={Boolean(cancelTargetAppt)}
        title="Cancel Appointment?"
        message={
          cancelTargetAppt?.paymentStatus === 'Paid'
            ? `Cancelling ${cancelTargetAppt?.doctorName} on ${formatDisplayDate(cancelTargetAppt?.date)} will release the slot and mark your payment as Refunded.`
            : `Are you sure you want to cancel your appointment with ${cancelTargetAppt?.doctorName}?`
        }
        confirmLabel="Cancel Visit"
        onConfirm={handleConfirmCancelAppointment}
        onCancel={() => setCancelTargetAppt(null)}
      />

      <ConfirmationDialog
        visible={Boolean(deleteApptId)}
        title="Delete Appointment?"
        message="Are you sure you want to delete this appointment record?"
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteApptId(null)}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    maxWidth: 1060,
    backgroundColor: COLORS.background,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  containerWide: {
    maxWidth: 1024,
    width: '100%',
    alignSelf: 'center',
  },
  careToggleBar: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm + 2,
  },
  pedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  pedQuickLinks: {
    flexDirection: 'row',
    gap: 6,
  },
  pedQuickLinkPill: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  pedQuickLinkText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pedChipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  pedChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pedChipActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  pedChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  pedChipTextActive: {
    color: COLORS.textInverse,
  },
  pedDomainChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pedDomainChipActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  pedDomainChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pedDomainChipTextActive: {
    color: COLORS.textInverse,
  },
  pedSpecChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  pedSpecChipActive: {
    backgroundColor: COLORS.navyPrimary,
    borderColor: COLORS.navyPrimary,
  },
  pedSpecChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pedSpecChipTextActive: {
    color: COLORS.textInverse,
  },
  pedScopeBanner: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  pedScopeFocus: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  pedScopeTags: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  doctorPortalBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  doctorPortalText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  hubTabsWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  hubTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: RADIUS.sm,
  },
  hubTabActive: {
    backgroundColor: COLORS.navyPrimary,
  },
  hubTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  hubTabTextActive: {
    color: COLORS.textInverse,
  },
  discoverHeader: {
    gap: SPACING.md,
    marginBottom: SPACING.md,
  },
  modeSelectorCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    ...SHADOWS.subtle,
  },
  modePrompt: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: SPACING.sm,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeCard: {
    minHeight: 44,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  modeCardActive: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  modeCardText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modeCardTextActive: {
    color: COLORS.textInverse,
  },
  resultsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resultsCount: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sortActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  resetText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    maxWidth: 180,
  },
  sortPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  gridRow: {
    gap: SPACING.md,
  },
  gridCard: {
    flex: 1,
  },
  listContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
  },
  demoNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.surfaceSubtle,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: SPACING.sm,
  },
  demoNoticeText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
  },
  myApptWrap: {
    flex: 1,
  },
  topControls: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  segmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  segmentWrap: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  segmentText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.textInverse,
  },
  calToggleBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calToggleBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  manualAddBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarCard: {
    marginTop: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  dateFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginTop: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  dateFilterText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  clearFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlayNavy,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingTop: SPACING.md,
    maxHeight: '92%',
    ...SHADOWS.elevated,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.lg,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calPickLabel: {
    ...TYPOGRAPHY.label,
    marginBottom: 8,
  },
  modalCalendar: {
    marginBottom: SPACING.md,
  },
  twoCol: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  colInput: {
    flex: 1,
  },
  demoFillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  demoFillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  msHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 6,
  },
  msActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  msUtilityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  msUtilityText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.secondaryDark,
  },
  msUtilityPillNavy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.navyPrimary,
  },
  msUtilityTextNavy: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textOnDark,
  },
  emergencyInterceptCard: {
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1.5,
    borderColor: COLORS.danger,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  emergencyInterceptHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  emergencyInterceptTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.dangerText,
  },
  emergencyInterceptBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.dangerText,
    fontWeight: '500',
  },
  nearestHospWrap: {
    marginBottom: SPACING.md,
    gap: 6,
  },
  nearestHospHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nearestHospTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  nearestHospLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  nearestHospScroll: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  nearestHospCard: {
    width: 248,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: 5,
  },
  nearestHospTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  nearestHospName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  nearestDistPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.navySoft,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  nearestDistText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.infoText,
    fontVariant: ['tabular-nums'],
  },
  nearestFacilityType: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.primary,
  },
  nearestSysRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 2,
  },
  nearestSysPill: {
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  nearestSysText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.secondaryDark,
  },
  msCompactBlock: {
    gap: SPACING.xs + 2,
  },
  msHelperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    flexWrap: 'wrap',
  },
  msTextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  msTextPillLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondaryDark,
  },
  msTextPillNavy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.navyPrimary,
  },
  msTextPillNavyLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textOnDark,
  },
  pedSectionSpacing: {
    marginTop: SPACING.sm,
  },
  pedSubChipsSpacing: {
    marginTop: SPACING.xs + 2,
  },
  hospTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.mintBorder,
  },
  hospToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.secondaryDark,
    fontVariant: ['tabular-nums'],
  },
  resetBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  nearestHospLinkBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
}));
