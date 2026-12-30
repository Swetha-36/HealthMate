import { FocusBanner, focusedRows } from '../../components/medmini/VoiceTools';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BadgeCheck,
  Calendar,
  CheckCircle2,
  HeartHandshake,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useToast } from '../../contexts/ToastContext';
import { toLocalDateString } from '../../utils/dateUtils';
import AppHeader from '../../components/common/AppHeader';
import ConfirmationDialog from '../../components/common/ConfirmationDialog';
import EmptyState from '../../components/common/EmptyState';
import PrimaryButton from '../../components/common/PrimaryButton';
import {
  BOOKING_MODES,
  CARE_CATEGORIES,
  CARE_GENDERS,
  CARE_LANGUAGES,
  CARE_PROVIDERS_CATALOG,
  computeHomeCareEstimate,
  formatCareInr,
} from '../../features/homeCare/careProvidersCatalog';
import {
  homeCareService,
  isActiveCareBooking,
} from '../../features/homeCare/homeCareService';
import CareProviderCard from '../../features/homeCare/components/CareProviderCard';
import FamilyCareLogCard from '../../features/homeCare/components/FamilyCareLogCard';

const TABS = [
  { key: 'find', label: 'Find Care' },
  { key: 'live', label: 'Live Care Log' },
  { key: 'past', label: 'Past Visits' },
];

const QUICK_TIME_SLOTS = [
  { value: '08:00', label: '08:00 AM' },
  { value: '10:00', label: '10:00 AM' },
  { value: '14:00', label: '02:00 PM' },
  { value: '18:00', label: '06:00 PM' },
];

function getQuickDates() {
  const now = new Date();
  return [
    { label: 'Today', offset: 0 },
    { label: 'Tomorrow', offset: 1 },
    { label: '+2 Days', offset: 2 },
  ].map(({ label, offset }) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    return { label, value: toLocalDateString(d) };
  });
}

export default function HomeHealthcareScreen({ navigation, route }) {
  const focusId = route?.params?.focusId;
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { showToast } = useToast();
  const {
    profile,
    familySnapshot,
    homeCareBookings,
    refreshHomeCareBookings,
  } = useAppData();

  const params = route?.params || {};
  const [lastParams, setLastParams] = useState(route?.params);
  const [activeTab, setActiveTab] = useState(
    params.initialTab && TABS.some((t) => t.key === params.initialTab)
      ? params.initialTab
      : 'find'
  );
  // A spoken shortcut can switch sections without remounting this screen or losing drafts.
  if (lastParams !== route?.params) {
    setLastParams(route?.params);
    if (TABS.some(tab => tab.key === params.initialTab)) setActiveTab(params.initialTab);
  }
  const [category, setCategory] = useState(params.initialCategory || 'all');
  const [languageFilter, setLanguageFilter] = useState('Any');
  const [genderFilter, setGenderFilter] = useState('any');
  const [providers, setProviders] = useState(CARE_PROVIDERS_CATALOG);

  const recipients = useMemo(() => {
    const self = {
      key: 'self',
      familyMemberId: null,
      label: 'For Me',
      name: profile?.fullName || 'Patient',
      address: profile?.address || 'Plot 42, Jubilee Hills, Hyderabad',
    };
    const fam = (familySnapshot?.members || [])
      .filter((m) => m && m.patientId !== 'patient_primary')
      .map((m) => ({
        key: m.id,
        familyMemberId: m.id,
        label: m.relationship || m.profile?.fullName?.split(/\s+/)[0] || 'Family',
        name: m.profile?.fullName || m.relationship || 'Family Member',
        address: m.profile?.address || profile?.address || 'Banjara Hills, Hyderabad',
      }));
    return [self, ...fam];
  }, [familySnapshot, profile]);

  const [selectedRecipientKey, setSelectedRecipientKey] = useState(() => {
    if (params.recipientFamilyMemberId) return params.recipientFamilyMemberId;
    return 'self';
  });
  const currentRecipient =
    recipients.find((r) => r.key === selectedRecipientKey) || recipients[0];

  // Booking sheet state
  const [selectedProvider, setSelectedProvider] = useState(null);
  const [bookingMode, setBookingMode] = useState(
    params.linkedAppointmentId ? 'per_trip' : 'shift_12h'
  );
  const [scheduledDate, setScheduledDate] = useState(
    params.scheduledDate || toLocalDateString(new Date())
  );
  const [startTime, setStartTime] = useState(params.startTime || '08:00');
  const [hoursCount, setHoursCount] = useState('2');
  const [serviceAddress, setServiceAddress] = useState(currentRecipient.address || '');
  const [hospitalName, setHospitalName] = useState(params.hospitalName || '');
  const [careInstructions, setCareInstructions] = useState('');
  const [consentUpdates, setConsentUpdates] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Live Care Log modals
  const [advancingId, setAdvancingId] = useState(null);
  const [noteTarget, setNoteTarget] = useState(null);
  const [noteText, setNoteText] = useState('');
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [replaceReason, setReplaceReason] = useState('');
  const [replaceUrgency, setReplaceUrgency] = useState('urgent');
  const [cancelTarget, setCancelTarget] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadProviders() {
      const list = await homeCareService.getProviders({
        category,
        language: languageFilter,
        gender: genderFilter,
      });
      if (active) setProviders(list);
    }
    loadProviders().catch(() => {});
    return () => {
      active = false;
    };
  }, [category, genderFilter, languageFilter]);

  const activeBookings = useMemo(
    () => (homeCareBookings || []).filter(isActiveCareBooking),
    [homeCareBookings]
  );
  const pastBookings = useMemo(
    () => (homeCareBookings || []).filter((b) => !isActiveCareBooking(b)),
    [homeCareBookings]
  );

  const openBookingSheet = (provider) => {
    setSelectedProvider(provider);
    setBookingMode(provider.category === 'hospital_companion' ? 'per_trip' : provider.category === 'physiotherapist' ? 'hourly' : 'shift_12h');
    setServiceAddress(currentRecipient.address || '');
    if (params.hospitalName && provider.category === 'hospital_companion') {
      setHospitalName(params.hospitalName);
    }
  };

  const estimate = computeHomeCareEstimate(
    selectedProvider,
    bookingMode,
    Number(hoursCount || 2)
  );

  const handleConfirmBooking = async () => {
    if (!selectedProvider) return;
    if (!serviceAddress.trim() || serviceAddress.trim().length < 5) {
      showToast({ type: 'warning', title: 'Address required', message: 'Enter a valid home or pickup address.' });
      return;
    }
    setSubmitting(true);
    try {
      const created = await homeCareService.createBooking({
        familyMemberId: currentRecipient.familyMemberId,
        patientName: params.patientName || currentRecipient.name,
        linkedAppointmentId: params.linkedAppointmentId || null,
        providerId: selectedProvider.id,
        bookingMode,
        scheduledDate: scheduledDate.trim() || toLocalDateString(new Date()),
        startTime: startTime.trim() || '08:00',
        hoursCount: Number(hoursCount || 2),
        serviceAddress: serviceAddress.trim(),
        hospitalName: hospitalName.trim() || null,
        careInstructions: careInstructions.trim() || null,
        consentFamilyUpdates: consentUpdates,
      });
      setSelectedProvider(null);
      setCareInstructions('');
      await refreshHomeCareBookings();
      setActiveTab('live');
      showToast({
        type: 'success',
        title: `Booking ${created.bookingCode} confirmed`,
        message: `Arrival Safety OTP: ${created.arrivalOtp}`,
        durationMs: 4000,
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Booking failed', message: err.message || 'Try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulateNext = async (booking) => {
    setAdvancingId(booking.id);
    try {
      const updated = await homeCareService.simulateNextCareMilestone(booking);
      await refreshHomeCareBookings();
      showToast({
        type: updated.status === 'completed' ? 'success' : 'info',
        title: updated.latestLog?.title || 'Care log updated',
        message: `${booking.providerName} · ${booking.patientName}`,
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Update failed', message: err.message || 'Try again.' });
    } finally {
      setAdvancingId(null);
    }
  };

  const handleSubmitNote = async () => {
    if (!noteTarget || !noteText.trim()) return;
    try {
      await homeCareService.appendLog(noteTarget.id, {
        eventType: 'note',
        title: 'Family instruction added',
        detail: noteText.trim(),
        statusBadge: 'info',
      });
      setNoteTarget(null);
      setNoteText('');
      await refreshHomeCareBookings();
      showToast({ type: 'success', title: 'Note shared', message: 'Added to live care log.' });
    } catch (err) {
      showToast({ type: 'danger', title: 'Could not add note', message: err.message });
    }
  };

  const handleSubmitReplacement = async () => {
    if (!replaceTarget || replaceReason.trim().length < 5) {
      showToast({ type: 'warning', title: 'Reason required', message: 'Briefly describe the concern (min 5 chars).' });
      return;
    }
    try {
      await homeCareService.requestReplacement(replaceTarget.id, {
        reason: replaceReason.trim(),
        urgency: replaceUrgency,
      });
      setReplaceTarget(null);
      setReplaceReason('');
      await refreshHomeCareBookings();
      showToast({
        type: 'warning',
        title: 'Safeguarding & replacement logged',
        message: 'Our care desk is assigning a verified replacement.',
      });
    } catch (err) {
      showToast({ type: 'danger', title: 'Request failed', message: err.message });
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancelTarget(null);
    try {
      await homeCareService.cancelBooking(target.id);
      await refreshHomeCareBookings();
      showToast({ type: 'info', title: 'Booking cancelled', message: target.bookingCode });
    } catch (err) {
      showToast({ type: 'danger', title: 'Cannot cancel', message: err.message });
    }
  };

  const handleCallProvider = async (booking) => {
    const rawPhone =
      booking?.providerPhone ||
      booking?.providerMeta?.phone ||
      '+91 40 2355 4800';
    const dial = String(rawPhone).replace(/[^\d+]/g, '');
    if (Platform.OS === 'web') {
      showToast({
        type: 'info',
        title: `Call ${booking?.providerName || 'Provider'}`,
        message: `Phone desk: ${rawPhone}`,
      });
    }
    try {
      const supported = await Linking.canOpenURL(`tel:${dial}`);
      if (!supported) {
        if (Platform.OS !== 'web') {
          showToast({
            type: 'info',
            title: `Call ${booking?.providerName || 'Provider'}`,
            message: `Phone desk: ${rawPhone}`,
          });
        }
        return;
      }
      await Linking.openURL(`tel:${dial}`);
    } catch {
      if (Platform.OS !== 'web') {
        showToast({
          type: 'info',
          title: `Call ${booking?.providerName || 'Provider'}`,
          message: `Phone desk: ${rawPhone}`,
        });
      }
    }
  };

  const handleRebook = (booking) => {
    const prov = CARE_PROVIDERS_CATALOG.find((p) => p.id === booking.providerId);
    if (prov) {
      openBookingSheet(prov);
      setActiveTab('find');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <AppHeader
        title="Home Care & Companions"
        subtitle="Verified caretakers, nurses, physio & escorts"
        onBack={() => navigation.goBack()}
      />

      {/* Tabs */}
      <View style={styles.tabWrap}>
        <View style={[styles.segmentBar, depthEnabled && LAYER_STYLES.cardSubtle]}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            const badge = tab.key === 'live' && activeBookings.length > 0 ? activeBookings.length : 0;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
                  {tab.label}
                  {badge > 0 ? ` (${badge})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          {activeTab === 'find' ? (
            <>
              {/* Recipient Selector */}
              <View style={styles.remoteBanner}>
                <ShieldCheck size={16} color={COLORS.primary} />
                <Text style={styles.remoteText}>
                  Remote Family Monitoring Enabled · Gov ID, police verification & 4-digit arrival OTP on every visit.
                </Text>
              </View>

              {params.linkedAppointmentId ? (
                <View style={styles.linkedApptCard}>
                  <Calendar size={15} color={COLORS.infoText} />
                  <Text style={styles.linkedApptText}>
                    Adding Hospital Companion for {params.hospitalName || 'upcoming appointment'} ({scheduledDate} · {startTime})
                  </Text>
                </View>
              ) : null}

              <Text style={styles.sectionLabel}>Care Recipient</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {recipients.map((rec) => {
                  const selected = rec.key === currentRecipient.key;
                  return (
                    <TouchableOpacity
                      key={rec.key}
                      onPress={() => setSelectedRecipientKey(rec.key)}
                      style={[styles.chip, selected && styles.chipNavy]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextInverse]}>{rec.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Category Filter */}
              <Text style={styles.sectionLabel}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
                {CARE_CATEGORIES.map((cat) => {
                  const selected = category === cat.key;
                  return (
                    <TouchableOpacity
                      key={cat.key}
                      onPress={() => setCategory(cat.key)}
                      style={[styles.chip, selected && styles.chipTeal]}
                    >
                      <Text style={[styles.chipText, selected && styles.chipTextTeal]}>{cat.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Language & Gender Preference Row */}
              <View style={styles.filterGroup}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRowSmall}>
                  {CARE_LANGUAGES.map((lang) => {
                    const active = languageFilter === lang;
                    return (
                      <TouchableOpacity
                        key={lang}
                        onPress={() => setLanguageFilter(lang)}
                        style={[styles.miniChip, active && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                          {lang === 'Any' ? 'Any Language' : lang}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <View style={styles.genderRow}>
                  {CARE_GENDERS.map((g) => {
                    const active = genderFilter === g.key;
                    return (
                      <TouchableOpacity
                        key={g.key}
                        onPress={() => setGenderFilter(g.key)}
                        style={[styles.miniChip, active && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                          {g.key === 'any' ? 'Any Gender' : g.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <Text style={styles.sectionLabel}>
                Verified Professionals ({providers.length})
              </Text>
              {providers.length === 0 ? (
                <EmptyState
                  icon={<HeartHandshake size={26} color={COLORS.primary} />}
                  title="No matching professionals"
                  message="Try loosening your language or gender filter to view all verified care professionals."
                />
              ) : (
                providers.map((prov) => (
                  <CareProviderCard
                    key={prov.id}
                    provider={prov}
                    onPress={() => openBookingSheet(prov)}
                  />
                ))
              )}
            </>
          ) : null}

          {activeTab === 'live' ? (
            activeBookings.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck size={26} color={COLORS.primary} />}
                title="No active care shifts"
                message="Book a caretaker, nurse, physiotherapist, or hospital companion to monitor arrival OTPs and live care logs."
                actionTitle="Find Care"
                onAction={() => setActiveTab('find')}
              />
            ) : (
              <>
              <FocusBanner navigation={navigation} id={focusId} rows={activeBookings}/>
              {focusedRows(activeBookings,focusId).map((b) => (
                <FamilyCareLogCard
                  key={b.id}
                  booking={b}
                  showDemoAdvance
                  advancing={advancingId === b.id}
                  onCallProvider={() => handleCallProvider(b)}
                  onSimulateNext={() => handleSimulateNext(b)}
                  onAddNote={() => {
                    setNoteTarget(b);
                    setNoteText('');
                  }}
                  onRequestReplacement={() => {
                    setReplaceTarget(b);
                    setReplaceReason('');
                  }}
                  onCancel={() => setCancelTarget(b)}
                />
              ))}
              </>
            )
          ) : null}

          {activeTab === 'past' ? (
            pastBookings.length === 0 ? (
              <EmptyState
                icon={<Calendar size={26} color={COLORS.primary} />}
                title="No past visits yet"
                message="Completed shifts with archived care logs and receipts will appear here."
              />
            ) : (
              <>
              <FocusBanner navigation={navigation} id={focusId} rows={pastBookings}/>
              {focusedRows(pastBookings,focusId).map((b) => (
                <View key={b.id} style={styles.pastCard}>
                  <View style={styles.pastTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pastName}>{b.providerName}</Text>
                      <Text style={styles.pastSub}>
                        For {b.patientName} · {b.scheduledDate} · {b.durationLabel}
                      </Text>
                    </View>
                    <Text style={styles.pastPrice}>{formatCareInr(b.totalInr)}</Text>
                  </View>
                  <View style={styles.pastFoot}>
                    <Text style={styles.pastStatus}>
                      {b.status === 'completed' ? 'Completed' : 'Cancelled'} · {(b.careLogs || []).length} log entries
                    </Text>
                    <TouchableOpacity onPress={() => handleRebook(b)} style={styles.rebookBtn}>
                      <Text style={styles.rebookText}>Rebook</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
              </>
            )
          ) : null}
        </View>
      </ScrollView>

      {/* Provider Profile & Booking Sheet */}
      <Modal
        visible={Boolean(selectedProvider)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProvider(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {selectedProvider?.fullName}
              </Text>
              <TouchableOpacity onPress={() => setSelectedProvider(null)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            {selectedProvider ? (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                <Text style={styles.sheetQual}>{selectedProvider.qualification}</Text>

                {/* Verification Checklist */}
                <View style={styles.verifyBox}>
                  <View style={styles.verifyLine}>
                    <CheckCircle2 size={14} color={COLORS.primary} />
                    <Text style={styles.verifyText}>Government ID Verified</Text>
                  </View>
                  <View style={styles.verifyLine}>
                    <CheckCircle2 size={14} color={COLORS.primary} />
                    <Text style={styles.verifyText}>Police Background Check: Verified</Text>
                  </View>
                  <View style={styles.verifyLine}>
                    <BadgeCheck size={14} color={COLORS.primary} />
                    <Text style={styles.verifyText}>{selectedProvider.agencyName}</Text>
                  </View>
                  <View style={styles.verifyLine}>
                    <ShieldCheck size={14} color={COLORS.primary} />
                    <Text style={styles.verifyText}>{selectedProvider.replacementPolicy}</Text>
                  </View>
                </View>

                {/* Explicit Scope Box */}
                <View
                  style={[
                    styles.scopeBox,
                    selectedProvider.clinicalTier === 'clinical' ? styles.scopeClinical : styles.scopeSupport,
                  ]}
                >
                  <Text style={styles.scopeHeading}>
                    {selectedProvider.clinicalTier === 'clinical'
                      ? 'Clinical Scope'
                      : 'Non-Clinical Support Scope'}
                  </Text>
                  <Text style={styles.scopeBody}>{selectedProvider.scopeNotice}</Text>
                </View>

                {/* Mode Picker */}
                <Text style={styles.sheetLabel}>Booking Mode</Text>
                <View style={styles.modeGrid}>
                  {BOOKING_MODES.map((m) => {
                    const active = bookingMode === m.key;
                    return (
                      <TouchableOpacity
                        key={m.key}
                        onPress={() => setBookingMode(m.key)}
                        style={[styles.modeChip, active && styles.chipTeal]}
                      >
                        <Text style={[styles.chipText, active && styles.chipTextTeal]}>{m.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.sheetLabel}>Quick Pick Date & Time</Text>
                <View style={styles.quickChipRow}>
                  {getQuickDates().map((qd) => {
                    const active = scheduledDate === qd.value;
                    return (
                      <TouchableOpacity
                        key={qd.value}
                        onPress={() => setScheduledDate(qd.value)}
                        style={[styles.miniChip, active && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                          {qd.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.quickChipRow}>
                  {QUICK_TIME_SLOTS.map((ts) => {
                    const active = startTime === ts.value;
                    return (
                      <TouchableOpacity
                        key={ts.value}
                        onPress={() => setStartTime(ts.value)}
                        style={[styles.miniChip, active && styles.miniChipActive]}
                      >
                        <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>
                          {ts.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.fieldRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetLabel}>Date</Text>
                    <TextInput
                      style={styles.input}
                      value={scheduledDate}
                      onChangeText={setScheduledDate}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetLabel}>Start Time</Text>
                    <TextInput
                      style={styles.input}
                      value={startTime}
                      onChangeText={setStartTime}
                      placeholder="08:00"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                  {bookingMode === 'hourly' ? (
                    <View style={{ width: 72 }}>
                      <Text style={styles.sheetLabel}>Hours</Text>
                      <TextInput
                        style={styles.input}
                        value={hoursCount}
                        onChangeText={(v) => setHoursCount(v.replace(/[^0-9]/g, ''))}
                        keyboardType="numeric"
                      />
                    </View>
                  ) : null}
                </View>

                {selectedProvider.category === 'hospital_companion' ? (
                  <>
                    <Text style={styles.sheetLabel}>Hospital Name & Gate</Text>
                    <TextInput
                      style={styles.input}
                      value={hospitalName}
                      onChangeText={setHospitalName}
                      placeholder="e.g., Apollo Hospitals — Jubilee Hills Gate 2"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </>
                ) : null}

                <Text style={styles.sheetLabel}>Home / Pickup Address</Text>
                <TextInput
                  style={styles.input}
                  value={serviceAddress}
                  onChangeText={setServiceAddress}
                  placeholder="Flat, Street, Landmark"
                  placeholderTextColor={COLORS.textMuted}
                />

                <Text style={styles.sheetLabel}>Special Care Instructions</Text>
                <TextInput
                  style={[styles.input, { minHeight: 56 }]}
                  value={careInstructions}
                  onChangeText={setCareInstructions}
                  multiline
                  placeholder="Diabetic diet, prefers Telugu, wheelchair required..."
                  placeholderTextColor={COLORS.textMuted}
                />

                <View style={styles.consentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.consentTitle}>Live Family Care Updates</Text>
                    <Text style={styles.consentSub}>Share timestamped arrival & care logs</Text>
                  </View>
                  <Switch
                    value={consentUpdates}
                    onValueChange={setConsentUpdates}
                    trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
                    thumbColor={COLORS.primary}
                  />
                </View>

                <View style={styles.totalBand}>
                  <Text style={styles.totalLabel}>{estimate.durationLabel}</Text>
                  <Text style={styles.totalVal}>{formatCareInr(estimate.totalInr)}</Text>
                </View>

                <PrimaryButton
                  title={submitting ? 'Confirming...' : `Confirm Booking · ${formatCareInr(estimate.totalInr)}`}
                  disabled={submitting}
                  onPress={handleConfirmBooking}
                  icon={submitting ? <ActivityIndicator size="small" color={COLORS.textInverse} /> : null}
                />
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Add Family Note Modal */}
      <Modal visible={Boolean(noteTarget)} transparent animationType="fade" onRequestClose={() => setNoteTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add Care Instruction / Note</Text>
              <TouchableOpacity onPress={() => setNoteTarget(null)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, { minHeight: 74 }]}
              multiline
              value={noteText}
              onChangeText={setNoteText}
              placeholder="e.g., Please offer warm water after the morning walk."
              placeholderTextColor={COLORS.textMuted}
            />
            <View style={{ marginTop: 12 }}>
              <PrimaryButton title="Save to Care Log" onPress={handleSubmitNote} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Safeguarding / Request Replacement Modal */}
      <Modal visible={Boolean(replaceTarget)} transparent animationType="fade" onRequestClose={() => setReplaceTarget(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ShieldAlert size={18} color={COLORS.danger} />
                <Text style={[styles.modalTitle, { color: COLORS.danger }]}>Report Concern / Replacement</Text>
              </View>
              <TouchableOpacity onPress={() => setReplaceTarget(null)}>
                <X size={20} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <View style={styles.urgencyRow}>
              {['urgent', 'standard'].map((u) => (
                <TouchableOpacity
                  key={u}
                  onPress={() => setReplaceUrgency(u)}
                  style={[styles.miniChip, replaceUrgency === u && { backgroundColor: COLORS.dangerBg, borderColor: COLORS.danger }]}
                >
                  <Text style={[styles.miniChipText, replaceUrgency === u && { color: COLORS.danger }]}>
                    {u === 'urgent' ? 'Urgent (<4h)' : 'Standard'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              style={[styles.input, { minHeight: 74, marginTop: 10 }]}
              multiline
              value={replaceReason}
              onChangeText={setReplaceReason}
              placeholder="Describe why you need a replacement or assistance..."
              placeholderTextColor={COLORS.textMuted}
            />
            <View style={{ marginTop: 12 }}>
              <PrimaryButton title="Submit Safeguarding Request" onPress={handleSubmitReplacement} />
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={Boolean(cancelTarget)}
        title="Cancel Home Care Booking?"
        message={`Cancel ${cancelTarget?.bookingCode || ''} with ${cancelTarget?.providerName || ''}?`}
        confirmLabel="Cancel Booking"
        cancelLabel="Keep"
        destructive
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: COLORS.background },
    scroll: { flex: 1, backgroundColor: COLORS.background },
    content: { padding: SPACING.lg, paddingBottom: SPACING.xxxl },
    inner: { width: '100%', maxWidth: 780, alignSelf: 'center' },
    tabWrap: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm, paddingBottom: SPACING.xs },
    segmentBar: {
      flexDirection: 'row',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 4,
    },
    segmentBtn: { flex: 1, paddingVertical: 9, borderRadius: RADIUS.sm, alignItems: 'center' },
    segmentBtnActive: { backgroundColor: COLORS.primaryFill },
    segmentText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
    segmentTextActive: { color: COLORS.textInverse },
    remoteBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      padding: 10,
      marginBottom: SPACING.md,
    },
    remoteText: { flex: 1, fontSize: 12, fontWeight: '600', color: COLORS.primary, lineHeight: 17 },
    linkedApptCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.navySoft,
      borderRadius: RADIUS.md,
      padding: 10,
      marginBottom: SPACING.md,
    },
    linkedApptText: { flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.infoText },
    sectionLabel: {
      fontSize: 11.5,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      color: COLORS.textSecondary,
      marginBottom: 7,
      marginTop: 4,
    },
    chipsRow: { gap: 8, paddingBottom: SPACING.sm },
    chipsRowSmall: { gap: 6, paddingBottom: 6 },
    chip: {
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    chipNavy: { backgroundColor: COLORS.navyPrimary, borderColor: COLORS.navyPrimary },
    chipTeal: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
    chipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
    chipTextInverse: { color: COLORS.textOnDark },
    chipTextTeal: { color: COLORS.primary },
    filterGroup: { marginBottom: SPACING.sm },
    genderRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    miniChip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    miniChipActive: { backgroundColor: COLORS.navySoft, borderColor: COLORS.info },
    miniChipText: { fontSize: 11.5, fontWeight: '600', color: COLORS.textSecondary },
    miniChipTextActive: { color: COLORS.infoText, fontWeight: '700' },
    pastCard: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      marginBottom: SPACING.sm + 2,
    },
    pastTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    pastName: { fontSize: 15, fontWeight: '700', color: COLORS.textPrimary },
    pastSub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
    pastPrice: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    pastFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 10,
      paddingTop: 8,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    pastStatus: { fontSize: 12, color: COLORS.textSecondary },
    rebookBtn: {
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
    },
    rebookText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    modalBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      justifyContent: 'flex-end',
      padding: SPACING.md,
    },
    modalSheet: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      padding: SPACING.lg,
      maxHeight: '88%',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
      gap: 10,
    },
    modalTitle: { flex: 1, fontSize: 16.5, fontWeight: '800', color: COLORS.textPrimary },
    sheetQual: { fontSize: 12.5, color: COLORS.textSecondary },
    verifyBox: {
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.md,
      padding: 10,
      gap: 5,
    },
    verifyLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    verifyText: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
    scopeBox: { borderRadius: RADIUS.md, padding: 10 },
    scopeClinical: { backgroundColor: COLORS.primarySoft, borderWidth: 1, borderColor: COLORS.mintBorder },
    scopeSupport: { backgroundColor: COLORS.navySoft, borderWidth: 1, borderColor: COLORS.border },
    scopeHeading: { fontSize: 11.5, fontWeight: '800', color: COLORS.infoText, textTransform: 'uppercase' },
    scopeBody: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, lineHeight: 17 },
    sheetLabel: { fontSize: 11.5, fontWeight: '700', color: COLORS.textSecondary, marginTop: 2 },
    modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
    modeChip: {
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    fieldRow: { flexDirection: 'row', gap: 8 },
    quickChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    input: {
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 11,
      paddingVertical: 9,
      fontSize: 13.5,
      color: COLORS.textPrimary,
    },
    consentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    consentTitle: { fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
    consentSub: { fontSize: 11.5, color: COLORS.textSecondary },
    totalBand: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: COLORS.navySoft,
      borderRadius: RADIUS.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    totalLabel: { fontSize: 13, fontWeight: '700', color: COLORS.infoText },
    totalVal: { fontSize: 18, fontWeight: '800', color: COLORS.infoText, fontVariant: ['tabular-nums'] },
    urgencyRow: { flexDirection: 'row', gap: 8 },
  })
);
